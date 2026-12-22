import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ApiTags } from '@nestjs/swagger';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { PermissionGuard, RequirePermissions } from '../auth/permissions';
import { PrismaService } from '../database/prisma.service';
import { InventoryService } from './inventory.service';
import { batchDeleteSchema, idSchema, purchaseSchema, receiptSchema, stockAdjustmentSchema, stockCreateSchema, warehouseSchema, type BatchDeleteInput, type PurchaseInput, type ReceiptInput, type StockAdjustmentInput, type StockCreateInput, type WarehouseInput } from '../validation/schemas';
import { ZodValidationPipe } from '../validation/zod-validation.pipe';

@ApiTags('Estoque e compras')
@Controller('inventory')
@UseGuards(SessionGuard, PermissionGuard)
@RequirePermissions('inventory.read')
export class InventoryController {
  constructor(private readonly prisma: PrismaService, private readonly inventory: InventoryService) {}
  @Get('stock')
  stock(@Req() req: AuthenticatedRequest) { return this.prisma.stockItem.findMany({ where: { organizationId: req.auth!.organizationId, deletedAt: null, product: { deletedAt: null }, warehouse: { status: 'ACTIVE' } }, include: { product: true, warehouse: true, lots: { orderBy: { expiresAt: 'asc' } } } }); }
  @Get('warehouses')
  warehouses(@Req() req: AuthenticatedRequest) { return this.prisma.warehouse.findMany({ where: { organizationId: req.auth!.organizationId, status: 'ACTIVE' }, orderBy: { name: 'asc' } }); }
  @Post('warehouses')
  @RequirePermissions('inventory.manage')
  async warehouse(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(warehouseSchema)) body: WarehouseInput) {
    const organizationId = req.auth!.organizationId;
    await this.prisma.branch.findFirstOrThrow({ where: { id: body.branchId, organizationId } });
    const existing = await this.prisma.warehouse.findFirst({ where: { organizationId, status: 'ACTIVE' } });
    if (existing) throw new ConflictException('A empresa utiliza somente o depósito Matriz');
    return this.prisma.warehouse.create({ data: { ...body, code: 'MATRIZ', name: 'Matriz', organizationId } });
  }
  @Post('stock')
  @RequirePermissions('inventory.manage')
  createStockItem(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(stockCreateSchema)) body: StockCreateInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const [warehouse, product, existing] = await Promise.all([
        tx.warehouse.findFirst({ where: { id: body.warehouseId, organizationId, status: 'ACTIVE' } }),
        tx.product.findFirst({ where: { id: body.productId, organizationId, status: 'ACTIVE', deletedAt: null } }),
        tx.stockItem.findFirst({ where: { warehouseId: body.warehouseId, productId: body.productId, organizationId } }),
      ]);
      if (!warehouse || !product) throw new BadRequestException('Produto ou depósito inexistente para esta empresa');
      if (existing) throw new ConflictException('Este produto já está cadastrado no depósito selecionado');
      const quantity = new Prisma.Decimal(body.quantity);
      const stock = await tx.stockItem.create({ data: { organizationId, warehouseId: body.warehouseId, productId: body.productId, physical: quantity, minimumStock: body.minimumStock, lowStockAlertEnabled: body.lowStockAlertEnabled } });
      if (quantity.gt(0)) {
        const stamp = Date.now();
        const lot = await tx.stockLot.create({ data: { stockItemId: stock.id, code: `CADASTRO-${stamp}`, quantity, unitCost: product.averageCost } });
        await tx.stockMovement.create({ data: { organizationId, stockItemId: stock.id, lotId: lot.id, type: 'ADJUSTMENT_IN', quantity, unitCost: product.averageCost, originType: 'INITIAL_STOCK_REGISTRATION', originId: `CADASTRO-${stock.id}-${stamp}`, reason: 'Quantidade inicial cadastrada pelo usuário', actorUserId: req.auth!.userId } });
      }
      return tx.stockItem.findUniqueOrThrow({ where: { id: stock.id }, include: { product: true, warehouse: true, lots: { orderBy: { expiresAt: 'asc' } } } });
    });
  }
  @Delete('stock')
  @RequirePermissions('inventory.manage')
  deleteStock(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(batchDeleteSchema)) body: BatchDeleteInput) {
    const organizationId = req.auth!.organizationId;
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.stockItem.findMany({ where: { organizationId, id: { in: [...new Set(body.ids)] }, deletedAt: null }, select: { id: true } });
      const ids = rows.map(({ id }) => id);
      if (ids.length === 0) return { deleted: 0 };
      await tx.stockItem.updateMany({ where: { organizationId, id: { in: ids }, deletedAt: null }, data: { deletedAt: new Date(), lowStockAlertEnabled: false } });
      await tx.auditLog.createMany({ data: ids.map((entityId) => ({ organizationId, actorUserId: req.auth!.userId, action: 'DELETE', entity: 'StockItem', entityId, sessionId: req.auth!.sessionId })) });
      return { deleted: ids.length };
    });
  }
  @Patch('stock/:id')
  @RequirePermissions('inventory.manage')
  adjustStock(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(stockAdjustmentSchema)) body: StockAdjustmentInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const stock = await tx.stockItem.findFirstOrThrow({ where: { id, organizationId, deletedAt: null }, include: { product: true, lots: { where: { quantity: { gt: 0 } }, orderBy: [{ expiresAt: 'asc' }, { receivedAt: 'asc' }] } } });
      const target = new Prisma.Decimal(body.physical);
      if (target.lt(stock.reserved)) throw new BadRequestException('O saldo físico não pode ser inferior ao saldo reservado');
      const delta = target.minus(stock.physical);
      const settingsChanged = !stock.minimumStock.eq(body.minimumStock) || stock.lowStockAlertEnabled !== body.lowStockAlertEnabled;
      if (delta.eq(0) && !settingsChanged) throw new BadRequestException('Altere o saldo ou a configuração do alerta');
      if (!delta.eq(0) && !body.reason) throw new BadRequestException('Informe o motivo quando alterar o saldo físico');
      const originId = `AJUSTE-${id}-${Date.now()}`;
      if (delta.gt(0)) {
        const lot = await tx.stockLot.create({ data: { stockItemId: id, code: `AJUSTE-${Date.now()}`, quantity: delta, unitCost: stock.product.averageCost } });
        await tx.stockMovement.create({ data: { organizationId, stockItemId: id, lotId: lot.id, type: 'ADJUSTMENT_IN', quantity: delta, unitCost: stock.product.averageCost, originType: 'MANUAL_STOCK_ADJUSTMENT', originId, reason: body.reason!, actorUserId: req.auth!.userId } });
      } else {
        let remaining = delta.abs();
        for (const lot of stock.lots) {
          if (remaining.lte(0)) break;
          const quantity = Prisma.Decimal.min(lot.quantity, remaining);
          await tx.stockLot.update({ where: { id: lot.id }, data: { quantity: { decrement: quantity } } });
          await tx.stockMovement.create({ data: { organizationId, stockItemId: id, lotId: lot.id, type: 'ADJUSTMENT_OUT', quantity: quantity.negated(), unitCost: lot.unitCost, originType: 'MANUAL_STOCK_ADJUSTMENT', originId, reason: body.reason!, actorUserId: req.auth!.userId } });
          remaining = remaining.minus(quantity);
        }
        if (remaining.gt(0)) throw new BadRequestException('Os lotes disponíveis não permitem concluir o ajuste');
      }
      return tx.stockItem.update({ where: { id }, data: { physical: target, minimumStock: body.minimumStock, lowStockAlertEnabled: body.lowStockAlertEnabled, version: { increment: 1 } }, include: { product: true, warehouse: true, lots: { orderBy: { expiresAt: 'asc' } } } });
    });
  }
  @Post('purchases')
  @RequirePermissions('purchases.manage')
  purchase(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(purchaseSchema)) body: PurchaseInput) {
    const organizationId = req.auth!.organizationId;
    const total = body.items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unitCost), 0).toFixed(2);
    return this.prisma.$transaction(async (tx) => {
      const productIds = [...new Set(body.items.map(({ productId }) => productId))];
      const [warehouse, supplier, products] = await Promise.all([
        tx.warehouse.findFirst({ where: { id: body.warehouseId, organizationId, status: 'ACTIVE' } }),
        tx.supplier.findFirst({ where: { id: body.supplierId, organizationId, deletedAt: null } }),
        tx.product.count({ where: { id: { in: productIds }, organizationId, deletedAt: null } }),
      ]);
      if (!warehouse || !supplier || products !== productIds.length) throw new BadRequestException('Referência de outra organização ou inexistente');
      return tx.purchaseOrder.create({ data: { organizationId, warehouseId: body.warehouseId, supplierId: body.supplierId, number: body.number, total, status: 'APPROVED', approvedAt: new Date(), items: { create: body.items } }, include: { items: true } });
    });
  }
  @Post('purchases/:id/receive')
  @RequirePermissions('purchases.receive')
  receive(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(receiptSchema)) body: ReceiptInput) { return this.inventory.receive(req.auth!.organizationId, req.auth!.userId, id, body); }
}
