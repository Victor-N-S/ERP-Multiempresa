import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ApiTags } from '@nestjs/swagger';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { PermissionGuard, RequirePermissions } from '../auth/permissions';
import { PrismaService } from '../database/prisma.service';
import {
  batchDeleteSchema, cancellationSchema, cashCloseSchema, cashOpenSchema, cashRegisterSchema, contractSchema, deliveryCompleteSchema, deliveryCreateSchema,
  financialAccountSchema, idSchema, payableUpdateSchema, projectSchema, quoteConversionSchema, quoteSchema, quoteVersionSchema, receivableUpdateSchema, saleSchema, serviceCompleteSchema,
  serviceMaterialSchema, serviceOrderSchema, settlementSchema, titleSchema,
  type BatchDeleteInput, type CancellationInput, type CashCloseInput, type CashOpenInput, type CashRegisterInput, type ContractInput, type DeliveryCompleteInput,
  type DeliveryCreateInput, type FinancialAccountInput, type PayableUpdateInput, type ProjectInput, type QuoteConversionInput, type QuoteInput, type QuoteVersionInput, type ReceivableUpdateInput,
  type SaleInput, type ServiceCompleteInput, type ServiceMaterialInput, type ServiceOrderInput, type SettlementInput, type TitleInput,
} from '../validation/schemas';
import { ZodValidationPipe } from '../validation/zod-validation.pipe';

@ApiTags('Operações')
@Controller('operations')
@UseGuards(SessionGuard, PermissionGuard)
export class OperationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('cash/registers')
  @RequirePermissions('cash.manage')
  cashRegisters(@Req() req: AuthenticatedRequest) {
    return this.prisma.cashRegister.findMany({ where: { organizationId: req.auth!.organizationId, deletedAt: null }, include: { sessions: { orderBy: { openedAt: 'desc' }, take: 5 } }, orderBy: { name: 'asc' } });
  }

  @Post('cash/registers')
  @RequirePermissions('cash.manage')
  async cashRegister(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(cashRegisterSchema)) body: CashRegisterInput) {
    const organizationId = req.auth!.organizationId;
    await this.prisma.branch.findFirstOrThrow({ where: { id: body.branchId, organizationId } });
    return this.prisma.cashRegister.create({ data: { ...body, organizationId } });
  }

  @Patch('cash/registers/:id')
  @RequirePermissions('cash.manage')
  updateCashRegister(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(cashRegisterSchema)) body: CashRegisterInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      await tx.branch.findFirstOrThrow({ where: { id: body.branchId, organizationId } });
      const before = await tx.cashRegister.findFirstOrThrow({ where: { id, organizationId, deletedAt: null } });
      const after = await tx.cashRegister.update({ where: { id }, data: body });
      await tx.auditLog.create({ data: { organizationId, actorUserId: req.auth!.userId, action: 'UPDATE', entity: 'CashRegister', entityId: id, before: { code: before.code, name: before.name }, after: { code: after.code, name: after.name }, sessionId: req.auth!.sessionId } });
      return after;
    });
  }

  @Delete('cash/registers')
  @RequirePermissions('cash.manage')
  deleteCashRegisters(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(batchDeleteSchema)) body: BatchDeleteInput) { return this.softDeleteOperational(req, 'CashRegister', body.ids); }

  @Post('cash/registers/:id/open')
  @RequirePermissions('cash.manage')
  openCash(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(cashOpenSchema)) body: CashOpenInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      await tx.cashRegister.findFirstOrThrow({ where: { id, organizationId } });
      const open = await tx.cashSession.findFirst({ where: { cashRegisterId: id, organizationId, closedAt: null } });
      if (open) throw new BadRequestException('Caixa já possui uma sessão aberta');
      const session = await tx.cashSession.create({ data: { organizationId, cashRegisterId: id, openedById: req.auth!.userId, openingAmount: body.openingAmount } });
      await tx.auditLog.create({ data: { organizationId, actorUserId: req.auth!.userId, action: 'OPEN', entity: 'CashSession', entityId: session.id, after: { openingAmount: body.openingAmount }, sessionId: req.auth!.sessionId } });
      return session;
    });
  }

  @Post('cash/sessions/:id/close')
  @RequirePermissions('cash.manage')
  closeCash(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(cashCloseSchema)) body: CashCloseInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      await tx.cashSession.findFirstOrThrow({ where: { id, organizationId, closedAt: null } });
      const session = await tx.cashSession.update({ where: { id }, data: { closedById: req.auth!.userId, closingAmount: body.closingAmount, closedAt: new Date() } });
      await tx.auditLog.create({ data: { organizationId, actorUserId: req.auth!.userId, action: 'CLOSE', entity: 'CashSession', entityId: id, after: { closingAmount: body.closingAmount }, sessionId: req.auth!.sessionId } });
      return session;
    });
  }

  @Get('sales')
  @RequirePermissions('sales.read')
  sales(@Req() req: AuthenticatedRequest) { return this.prisma.sale.findMany({ where: { organizationId: req.auth!.organizationId, deletedAt: null }, include: { items: true, payments: true }, orderBy: { createdAt: 'desc' } }); }

  @Delete('sales')
  @RequirePermissions('sales.manage')
  deleteSales(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(batchDeleteSchema)) body: BatchDeleteInput) { return this.softDeleteOperational(req, 'Sale', body.ids); }

  @Post('sales')
  @RequirePermissions('sales.manage')
  sale(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(saleSchema)) body: SaleInput) {
    const subtotal = body.items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unitPrice), 0);
    const discount = Number(body.discount ?? 0);
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const [branch, warehouse, customer] = await Promise.all([
        tx.branch.findFirst({ where: { id: body.branchId, organizationId } }),
        tx.warehouse.findFirst({ where: { id: body.warehouseId, organizationId, status: 'ACTIVE' } }),
        body.customerId ? tx.customer.findFirst({ where: { id: body.customerId, organizationId, deletedAt: null } }) : Promise.resolve(true),
      ]);
      if (!branch || !warehouse || !customer) throw new BadRequestException('Referência de outra organização ou inexistente');
      const sale = await tx.sale.create({ data: { organizationId: req.auth!.organizationId, branchId: body.branchId, warehouseId: body.warehouseId, number: body.number, customerId: body.customerId, cashSessionId: body.cashSessionId, deliveryDate: body.deliveryDate ? new Date(body.deliveryDate) : null, subtotal: subtotal.toFixed(2), discount: discount.toFixed(2), total: (subtotal - discount).toFixed(2), status: body.status, items: { create: body.items.map((item) => ({ ...item, total: (Number(item.quantity) * Number(item.unitPrice)).toFixed(2) })) }, payments: { create: body.status === 'PAID' ? body.payments : [] } }, include: { items: true, payments: true } });
      if (body.status === 'PAID') await this.consumeSaleStock(tx, organizationId, req.auth!.userId, body.warehouseId, sale.id, body.items);
      return sale;
    });
  }

  @Patch('sales/:id')
  @RequirePermissions('sales.manage')
  updateSale(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(saleSchema)) body: SaleInput) {
    const subtotal = body.items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unitPrice), 0);
    const discount = Number(body.discount ?? 0);
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const existing = await tx.sale.findFirstOrThrow({ where: { id, organizationId, deletedAt: null } });
      if (existing.status !== 'DRAFT') throw new BadRequestException('Somente pedidos em orçamento podem ser editados');
      const [branch, warehouse, customer] = await Promise.all([
        tx.branch.findFirst({ where: { id: body.branchId, organizationId } }),
        tx.warehouse.findFirst({ where: { id: body.warehouseId, organizationId, status: 'ACTIVE' } }),
        body.customerId ? tx.customer.findFirst({ where: { id: body.customerId, organizationId, deletedAt: null } }) : Promise.resolve(true),
      ]);
      if (!branch || !warehouse || !customer) throw new BadRequestException('Referência de outra organização ou inexistente');
      await tx.saleItem.deleteMany({ where: { saleId: id } });
      await tx.salePayment.deleteMany({ where: { saleId: id } });
      const sale = await tx.sale.update({ where: { id }, data: { branchId: body.branchId, warehouseId: body.warehouseId, number: body.number, customerId: body.customerId ?? null, cashSessionId: body.cashSessionId ?? null, deliveryDate: body.deliveryDate ? new Date(body.deliveryDate) : null, subtotal: subtotal.toFixed(2), discount: discount.toFixed(2), total: (subtotal - discount).toFixed(2), status: body.status, items: { create: body.items.map((item) => ({ ...item, total: (Number(item.quantity) * Number(item.unitPrice)).toFixed(2) })) }, payments: { create: body.status === 'PAID' ? body.payments : [] } }, include: { items: true, payments: true } });
      if (body.status === 'PAID') await this.consumeSaleStock(tx, organizationId, req.auth!.userId, body.warehouseId, id, body.items);
      await tx.auditLog.create({ data: { organizationId, actorUserId: req.auth!.userId, action: 'UPDATE', entity: 'Sale', entityId: id, before: { status: existing.status, number: existing.number, total: existing.total.toString() }, after: { status: sale.status, number: sale.number, total: sale.total.toString() }, sessionId: req.auth!.sessionId } });
      return sale;
    });
  }

  @Post('sales/:id/cancel')
  @RequirePermissions('sales.cancel')
  cancelSale(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(cancellationSchema)) body: CancellationInput) {
    return this.prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findFirstOrThrow({ where: { id, organizationId: req.auth!.organizationId, deletedAt: null, status: { in: ['DRAFT', 'PAID', 'COMPLETED'] } } });
      const movements = await tx.stockMovement.findMany({ where: { organizationId: req.auth!.organizationId, originType: 'SALE', originId: id, type: 'SALE_OUT' } });
      for (const movement of movements) {
        const quantity = movement.quantity.abs();
        await tx.stockItem.update({ where: { id: movement.stockItemId }, data: { physical: { increment: quantity }, version: { increment: 1 } } });
        if (movement.lotId) await tx.stockLot.update({ where: { id: movement.lotId }, data: { quantity: { increment: quantity } } });
        await tx.stockMovement.create({ data: { organizationId: req.auth!.organizationId, stockItemId: movement.stockItemId, lotId: movement.lotId, type: 'REVERSAL', quantity, unitCost: movement.unitCost, originType: 'SALE_CANCELLATION', originId: id, reason: body.reason, actorUserId: req.auth!.userId, reversalOfId: movement.id } });
      }
      return tx.sale.update({ where: { id: sale.id }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
    });
  }

  private async consumeSaleStock(tx: Prisma.TransactionClient, organizationId: string, userId: string, warehouseId: string, saleId: string, items: SaleInput['items']) {
    for (const item of items) {
      let remaining = new Prisma.Decimal(item.quantity);
      const stock = await tx.stockItem.findFirst({ where: { organizationId, warehouseId, productId: item.productId, deletedAt: null, product: { deletedAt: null } }, include: { lots: { where: { quantity: { gt: 0 } }, orderBy: [{ expiresAt: 'asc' }, { receivedAt: 'asc' }] } } });
      if (!stock || stock.physical.minus(stock.reserved).lt(remaining)) throw new BadRequestException('Estoque disponível insuficiente');
      for (const lot of stock.lots) {
        if (remaining.lte(0)) break;
        const consumed = Prisma.Decimal.min(lot.quantity, remaining);
        await tx.stockLot.update({ where: { id: lot.id }, data: { quantity: { decrement: consumed } } });
        await tx.stockMovement.create({ data: { organizationId, stockItemId: stock.id, lotId: lot.id, type: 'SALE_OUT', quantity: consumed.negated(), unitCost: item.unitCost, originType: 'SALE', originId: saleId, reason: 'Venda confirmada', actorUserId: userId } });
        remaining = remaining.minus(consumed);
      }
      await tx.stockItem.update({ where: { id: stock.id }, data: { physical: { decrement: item.quantity }, version: { increment: 1 } } });
    }
  }

  @Get('finance/receivables')
  @RequirePermissions('finance.read')
  receivables(@Req() req: AuthenticatedRequest) { return this.prisma.accountReceivable.findMany({ where: { organizationId: req.auth!.organizationId, deletedAt: null }, orderBy: { dueDate: 'asc' } }); }

  @Delete('finance/receivables')
  @RequirePermissions('finance.manage')
  deleteReceivables(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(batchDeleteSchema)) body: BatchDeleteInput) { return this.softDeleteOperational(req, 'AccountReceivable', body.ids); }

  @Post('finance/accounts')
  @RequirePermissions('finance.manage')
  financialAccount(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(financialAccountSchema)) body: FinancialAccountInput) { return this.prisma.financialAccount.create({ data: { ...body, organizationId: req.auth!.organizationId } }); }

  @Post('finance/receivables')
  @RequirePermissions('finance.manage')
  receivable(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(titleSchema)) body: TitleInput) { return this.prisma.accountReceivable.create({ data: { customerId: body.customerId, originType: body.originType, originId: body.originId, description: body.description, amount: body.amount, dueDate: new Date(body.dueDate), organizationId: req.auth!.organizationId } }); }

  @Patch('finance/receivables/:id')
  @RequirePermissions('finance.manage')
  updateReceivable(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(receivableUpdateSchema)) body: ReceivableUpdateInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const before = await tx.accountReceivable.findFirstOrThrow({ where: { id, organizationId, deletedAt: null } });
      if (new Prisma.Decimal(body.amount).lt(before.receivedAmount)) throw new BadRequestException('O valor não pode ser inferior ao total já recebido');
      const dueDate = new Date(body.dueDate);
      const nextStatus = before.status === 'CANCELLED' ? 'CANCELLED' : before.receivedAmount.eq(body.amount) ? 'SETTLED' : before.receivedAmount.gt(0) ? 'PARTIAL' : dueDate < new Date() ? 'OVERDUE' : 'PENDING';
      const after = await tx.accountReceivable.update({ where: { id }, data: { description: body.description, amount: body.amount, dueDate, status: nextStatus } });
      await tx.auditLog.create({ data: { organizationId, actorUserId: req.auth!.userId, action: 'UPDATE', entity: 'AccountReceivable', entityId: id, before: { description: before.description, amount: before.amount.toString(), dueDate: before.dueDate.toISOString() }, after: { description: after.description, amount: after.amount.toString(), dueDate: after.dueDate.toISOString() }, sessionId: req.auth!.sessionId } });
      return after;
    });
  }

  @Post('finance/payables')
  @RequirePermissions('finance.manage')
  async payable(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(titleSchema)) body: TitleInput) {
    const organizationId = req.auth!.organizationId;
    if (body.supplierId) await this.prisma.supplier.findFirstOrThrow({ where: { id: body.supplierId, organizationId, deletedAt: null } });
    return this.prisma.accountPayable.create({ data: { supplierId: body.supplierId, originType: body.originType, originId: body.originId, description: body.description, amount: body.amount, dueDate: new Date(body.dueDate), organizationId } });
  }

  @Get('finance/payables')
  @RequirePermissions('finance.read')
  payables(@Req() req: AuthenticatedRequest, @Query('from') from?: string, @Query('to') to?: string) {
    if ((from && !to) || (!from && to)) throw new BadRequestException('Informe a data inicial e a data final');
    const fromDate = from ? new Date(from) : undefined;
    const toDate = to ? new Date(to) : undefined;
    if ((fromDate && Number.isNaN(fromDate.valueOf())) || (toDate && Number.isNaN(toDate.valueOf())) || (fromDate && toDate && fromDate > toDate)) {
      throw new BadRequestException('Período de vencimento inválido');
    }
    return this.prisma.accountPayable.findMany({
      where: {
        organizationId: req.auth!.organizationId,
        deletedAt: null,
        ...(fromDate && toDate ? { dueDate: { gte: fromDate, lte: toDate } } : {}),
      },
      orderBy: { dueDate: 'asc' },
    });
  }

  @Delete('finance/payables')
  @RequirePermissions('finance.manage')
  deletePayables(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(batchDeleteSchema)) body: BatchDeleteInput) { return this.softDeleteOperational(req, 'AccountPayable', body.ids); }

  @Patch('finance/payables/:id')
  @RequirePermissions('finance.manage')
  updatePayable(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(payableUpdateSchema)) body: PayableUpdateInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const before = await tx.accountPayable.findFirstOrThrow({ where: { id, organizationId, deletedAt: null } });
      if (new Prisma.Decimal(body.amount).lt(before.paidAmount)) throw new BadRequestException('O valor não pode ser inferior ao total já pago');
      if (body.supplierId) await tx.supplier.findFirstOrThrow({ where: { id: body.supplierId, organizationId, deletedAt: null } });
      const dueDate = new Date(body.dueDate);
      const nextStatus = before.status === 'CANCELLED' ? 'CANCELLED' : before.paidAmount.eq(body.amount) ? 'SETTLED' : before.paidAmount.gt(0) ? 'PARTIAL' : dueDate < new Date() ? 'OVERDUE' : 'PENDING';
      const after = await tx.accountPayable.update({ where: { id }, data: { supplierId: body.supplierId ?? null, description: body.description, amount: body.amount, dueDate, status: nextStatus } });
      await tx.auditLog.create({ data: { organizationId, actorUserId: req.auth!.userId, action: 'UPDATE', entity: 'AccountPayable', entityId: id, before: { description: before.description, amount: before.amount.toString(), dueDate: before.dueDate.toISOString() }, after: { description: after.description, amount: after.amount.toString(), dueDate: after.dueDate.toISOString() }, sessionId: req.auth!.sessionId } });
      return after;
    });
  }

  @Post('finance/receivables/:id/settle')
  @RequirePermissions('finance.settle')
  settleReceivable(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(settlementSchema)) body: SettlementInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const [title, account] = await Promise.all([
        tx.accountReceivable.findFirstOrThrow({ where: { id, organizationId, deletedAt: null, status: { in: ['PENDING', 'PARTIAL', 'OVERDUE'] } } }),
        tx.financialAccount.findFirstOrThrow({ where: { id: body.accountId, organizationId } }),
      ]);
      const amount = new Prisma.Decimal(body.amount);
      const newTotal = title.receivedAmount.plus(amount);
      if (amount.lte(0) || newTotal.gt(title.amount)) throw new BadRequestException('Valor de recebimento inválido');
      await tx.financialTransaction.create({ data: { organizationId, accountId: account.id, direction: 'IN', amount, occurredAt: body.occurredAt ? new Date(body.occurredAt) : new Date(), description: title.description, originType: 'ACCOUNT_RECEIVABLE', originId: title.id } });
      return tx.accountReceivable.update({ where: { id }, data: { receivedAmount: newTotal, status: newTotal.eq(title.amount) ? 'SETTLED' : 'PARTIAL' } });
    });
  }

  @Post('finance/payables/:id/settle')
  @RequirePermissions('finance.settle')
  settlePayable(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(settlementSchema)) body: SettlementInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const [title, account] = await Promise.all([
        tx.accountPayable.findFirstOrThrow({ where: { id, organizationId, deletedAt: null, status: { in: ['PENDING', 'PARTIAL', 'OVERDUE'] } } }),
        tx.financialAccount.findFirstOrThrow({ where: { id: body.accountId, organizationId } }),
      ]);
      const amount = new Prisma.Decimal(body.amount);
      const newTotal = title.paidAmount.plus(amount);
      if (amount.lte(0) || newTotal.gt(title.amount)) throw new BadRequestException('Valor de pagamento inválido');
      await tx.financialTransaction.create({ data: { organizationId, accountId: account.id, direction: 'OUT', amount, occurredAt: body.occurredAt ? new Date(body.occurredAt) : new Date(), description: title.description, originType: 'ACCOUNT_PAYABLE', originId: title.id } });
      return tx.accountPayable.update({ where: { id }, data: { paidAmount: newTotal, status: newTotal.eq(title.amount) ? 'SETTLED' : 'PARTIAL' } });
    });
  }

  @Get('finance/cashflow')
  @RequirePermissions('finance.read')
  async cashflow(@Req() req: AuthenticatedRequest) {
    const rows = await this.prisma.financialTransaction.findMany({ where: { organizationId: req.auth!.organizationId }, orderBy: { occurredAt: 'asc' } });
    return rows.reduce((acc, row) => acc.plus(row.direction === 'IN' ? row.amount : row.amount.negated()), new Prisma.Decimal(0)).toFixed(2);
  }

  @Post('projects')
  @RequirePermissions('projects.manage')
  project(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(projectSchema)) body: ProjectInput) { return this.prisma.project.create({ data: { ...body, organizationId: req.auth!.organizationId } }); }

  @Post('service-orders')
  @RequirePermissions('service_orders.manage')
  serviceOrder(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(serviceOrderSchema)) body: ServiceOrderInput) { return this.prisma.serviceOrder.create({ data: { organizationId: req.auth!.organizationId, customerId: body.customerId, projectId: body.projectId, number: body.number, scheduledAt: new Date(body.scheduledAt), address: body.address as Prisma.InputJsonValue } }); }

  @Patch('service-orders/:id')
  @RequirePermissions('service_orders.manage')
  updateServiceOrder(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(serviceOrderSchema)) body: ServiceOrderInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const before = await tx.serviceOrder.findFirstOrThrow({ where: { id, organizationId, deletedAt: null } });
      if (before.status === 'COMPLETED' || before.status === 'CANCELLED') throw new BadRequestException('Ordens concluídas ou canceladas não podem ser editadas');
      await tx.customer.findFirstOrThrow({ where: { id: body.customerId, organizationId, deletedAt: null } });
      if (body.projectId) await tx.project.findFirstOrThrow({ where: { id: body.projectId, organizationId } });
      const after = await tx.serviceOrder.update({ where: { id }, data: { customerId: body.customerId, projectId: body.projectId ?? null, number: body.number, scheduledAt: new Date(body.scheduledAt), address: body.address as Prisma.InputJsonValue } });
      await tx.auditLog.create({ data: { organizationId, actorUserId: req.auth!.userId, action: 'UPDATE', entity: 'ServiceOrder', entityId: id, before: { number: before.number, scheduledAt: before.scheduledAt.toISOString() }, after: { number: after.number, scheduledAt: after.scheduledAt.toISOString() }, sessionId: req.auth!.sessionId } });
      return after;
    });
  }

  @Post('quotes')
  @RequirePermissions('quotes.manage')
  quote(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(quoteSchema)) body: QuoteInput) {
    return this.prisma.quote.create({ data: { organizationId: req.auth!.organizationId, customerId: body.customerId, number: body.number, validUntil: new Date(body.validUntil), total: body.total, versions: { create: { version: 1, snapshot: body.snapshot as Prisma.InputJsonValue } } }, include: { versions: true } });
  }

  @Patch('quotes/:id')
  @RequirePermissions('quotes.manage')
  updateQuote(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(quoteSchema)) body: QuoteInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const before = await tx.quote.findFirstOrThrow({ where: { id, organizationId, deletedAt: null }, include: { versions: { orderBy: { version: 'desc' }, take: 1 } } });
      if (before.status === 'CONVERTED' || before.status === 'CANCELLED') throw new BadRequestException('Orçamentos convertidos ou cancelados não podem ser editados');
      await tx.customer.findFirstOrThrow({ where: { id: body.customerId, organizationId, deletedAt: null } });
      const after = await tx.quote.update({ where: { id }, data: { customerId: body.customerId, number: body.number, validUntil: new Date(body.validUntil), total: body.total, versions: { create: { version: (before.versions[0]?.version ?? 0) + 1, snapshot: body.snapshot as Prisma.InputJsonValue } } }, include: { versions: { orderBy: { version: 'desc' }, take: 1 } } });
      await tx.auditLog.create({ data: { organizationId, actorUserId: req.auth!.userId, action: 'UPDATE', entity: 'Quote', entityId: id, before: { number: before.number, total: before.total.toString() }, after: { number: after.number, total: after.total.toString(), version: after.versions[0]?.version }, sessionId: req.auth!.sessionId } });
      return after;
    });
  }

  @Get('quotes')
  @RequirePermissions('quotes.manage')
  quotes(@Req() req: AuthenticatedRequest) { return this.prisma.quote.findMany({ where: { organizationId: req.auth!.organizationId, deletedAt: null }, include: { versions: { orderBy: { version: 'desc' }, take: 1 } }, orderBy: { validUntil: 'desc' } }); }

  @Delete('quotes')
  @RequirePermissions('quotes.manage')
  deleteQuotes(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(batchDeleteSchema)) body: BatchDeleteInput) { return this.softDeleteOperational(req, 'Quote', body.ids); }

  @Post('quotes/:id/convert')
  @RequirePermissions('quotes.manage', 'projects.manage')
  convertQuote(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(quoteConversionSchema)) body: QuoteConversionInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const quote = await tx.quote.findFirstOrThrow({ where: { id, organizationId, deletedAt: null, status: { in: ['DRAFT', 'SENT', 'APPROVED'] } } });
      const project = await tx.project.create({ data: { organizationId, customerId: quote.customerId, code: body.projectCode, name: body.projectName, revenue: quote.total, status: 'PLANNING' } });
      await tx.quote.update({ where: { id }, data: { status: 'CONVERTED' } });
      await tx.auditLog.create({ data: { organizationId, actorUserId: req.auth!.userId, action: 'CONVERT', entity: 'Quote', entityId: id, after: { projectId: project.id }, sessionId: req.auth!.sessionId } });
      return project;
    });
  }

  @Post('quotes/:id/versions')
  @RequirePermissions('quotes.manage')
  quoteVersion(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(quoteVersionSchema)) body: QuoteVersionInput) {
    return this.prisma.$transaction(async (tx) => {
      await tx.quote.findFirstOrThrow({ where: { id, organizationId: req.auth!.organizationId, deletedAt: null } });
      await tx.quote.update({ where: { id }, data: { total: body.total } });
      return tx.quoteVersion.create({ data: { quoteId: id, version: body.version, snapshot: body.snapshot as Prisma.InputJsonValue } });
    });
  }

  @Post('contracts')
  @RequirePermissions('contracts.manage')
  contract(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(contractSchema)) body: ContractInput) { return this.prisma.contract.create({ data: { ...body, startsAt: new Date(body.startsAt), endsAt: new Date(body.endsAt), organizationId: req.auth!.organizationId } }); }

  @Post('service-orders/:id/complete')
  @RequirePermissions('service_orders.complete')
  completeServiceOrder(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(serviceCompleteSchema)) body: ServiceCompleteInput) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.serviceOrder.findFirstOrThrow({ where: { id, organizationId: req.auth!.organizationId, deletedAt: null, status: { in: ['SCHEDULED', 'IN_PROGRESS', 'PAUSED'] } } });
      const updated = await tx.serviceOrder.update({ where: { id }, data: { status: 'COMPLETED', workedMinutes: body.workedMinutes, signatureKey: body.signatureKey } });
      if (order.projectId) await tx.project.update({ where: { id: order.projectId }, data: { status: 'IN_PROGRESS' } });
      return updated;
    });
  }

  @Get('service-orders')
  @RequirePermissions('service_orders.manage')
  serviceOrders(@Req() req: AuthenticatedRequest) { return this.prisma.serviceOrder.findMany({ where: { organizationId: req.auth!.organizationId, deletedAt: null }, include: { materials: true }, orderBy: { scheduledAt: 'desc' } }); }

  @Delete('service-orders')
  @RequirePermissions('service_orders.manage')
  deleteServiceOrders(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(batchDeleteSchema)) body: BatchDeleteInput) { return this.softDeleteOperational(req, 'ServiceOrder', body.ids); }

  @Post('service-orders/:id/materials')
  @RequirePermissions('service_orders.manage', 'inventory.manage')
  addServiceMaterial(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(serviceMaterialSchema)) body: ServiceMaterialInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const order = await tx.serviceOrder.findFirstOrThrow({ where: { id, organizationId, deletedAt: null, status: { in: ['SCHEDULED', 'IN_PROGRESS', 'PAUSED'] } } });
      const stock = await tx.stockItem.findFirst({ where: { organizationId, warehouseId: body.warehouseId, productId: body.productId, deletedAt: null, product: { deletedAt: null } }, include: { lots: { where: { quantity: { gt: 0 } }, orderBy: [{ expiresAt: 'asc' }, { receivedAt: 'asc' }] } } });
      let remaining = new Prisma.Decimal(body.quantity);
      if (!stock || stock.physical.minus(stock.reserved).lt(remaining)) throw new BadRequestException('Estoque disponível insuficiente');
      for (const lot of stock.lots) {
        if (remaining.lte(0)) break;
        const consumed = Prisma.Decimal.min(lot.quantity, remaining);
        await tx.stockLot.update({ where: { id: lot.id }, data: { quantity: { decrement: consumed } } });
        await tx.stockMovement.create({ data: { organizationId, stockItemId: stock.id, lotId: lot.id, type: 'SERVICE_OUT', quantity: consumed.negated(), unitCost: body.unitCost, originType: 'SERVICE_ORDER', originId: id, reason: 'Material utilizado em ordem de serviço', actorUserId: req.auth!.userId } });
        remaining = remaining.minus(consumed);
      }
      await tx.stockItem.update({ where: { id: stock.id }, data: { physical: { decrement: body.quantity }, version: { increment: 1 } } });
      const material = await tx.serviceOrderMaterial.create({ data: { serviceOrderId: id, productId: body.productId, planned: body.quantity, consumed: body.quantity } });
      if (order.projectId && body.unitCost) await tx.project.update({ where: { id: order.projectId }, data: { actualCost: { increment: new Prisma.Decimal(body.quantity).mul(body.unitCost) } } });
      return material;
    });
  }

  @Get('deliveries')
  @RequirePermissions('deliveries.manage')
  deliveries(@Req() req: AuthenticatedRequest) { return this.prisma.delivery.findMany({ where: { organizationId: req.auth!.organizationId, deletedAt: null }, include: { occurrences: { orderBy: { createdAt: 'desc' } } }, orderBy: { scheduledAt: 'desc' } }); }

  @Delete('deliveries')
  @RequirePermissions('deliveries.manage')
  deleteDeliveries(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(batchDeleteSchema)) body: BatchDeleteInput) { return this.softDeleteOperational(req, 'Delivery', body.ids); }

  @Post('deliveries')
  @RequirePermissions('deliveries.manage')
  createDelivery(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(deliveryCreateSchema)) body: DeliveryCreateInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      await tx.sale.findFirstOrThrow({ where: { id: body.saleId, organizationId, deletedAt: null } });
      return tx.delivery.create({ data: { saleId: body.saleId, recipient: body.recipient, phone: body.phone, address: body.address as Prisma.InputJsonValue, scheduledAt: new Date(body.scheduledAt), organizationId, occurrences: { create: { status: 'AGUARDANDO_SEPARACAO', notes: 'Entrega criada' } } } });
    });
  }

  @Patch('deliveries/:id')
  @RequirePermissions('deliveries.manage')
  updateDelivery(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(deliveryCreateSchema)) body: DeliveryCreateInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const before = await tx.delivery.findFirstOrThrow({ where: { id, organizationId, deletedAt: null } });
      if (before.status === 'ENTREGUE') throw new BadRequestException('Entregas concluídas não podem ser editadas');
      await tx.sale.findFirstOrThrow({ where: { id: body.saleId, organizationId, deletedAt: null } });
      const after = await tx.delivery.update({ where: { id }, data: { saleId: body.saleId, recipient: body.recipient, phone: body.phone, address: body.address as Prisma.InputJsonValue, scheduledAt: new Date(body.scheduledAt) } });
      await tx.auditLog.create({ data: { organizationId, actorUserId: req.auth!.userId, action: 'UPDATE', entity: 'Delivery', entityId: id, before: { recipient: before.recipient, scheduledAt: before.scheduledAt.toISOString() }, after: { recipient: after.recipient, scheduledAt: after.scheduledAt.toISOString() }, sessionId: req.auth!.sessionId } });
      return after;
    });
  }

  @Post('deliveries/:id/complete')
  @RequirePermissions('deliveries.manage')
  completeDelivery(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(deliveryCompleteSchema)) body: DeliveryCompleteInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      await tx.delivery.findFirstOrThrow({ where: { id, organizationId, deletedAt: null, status: { not: 'ENTREGUE' } } });
      const delivery = await tx.delivery.update({ where: { id }, data: { status: 'ENTREGUE', receivedBy: body.receivedBy, proofObjectKey: body.proofObjectKey, occurrences: { create: { status: 'ENTREGUE', notes: body.notes } } } });
      await tx.auditLog.create({ data: { organizationId, actorUserId: req.auth!.userId, action: 'COMPLETE', entity: 'Delivery', entityId: id, after: { status: 'ENTREGUE', receivedBy: body.receivedBy }, sessionId: req.auth!.sessionId } });
      return delivery;
    });
  }

  @Get('dashboard')
  @RequirePermissions('dashboard.read')
  async dashboard(@Req() req: AuthenticatedRequest, @Query('month') month?: string) {
    const organizationId = req.auth!.organizationId;
    const currentParts = new Intl.DateTimeFormat('pt-BR', {
      year: 'numeric', month: '2-digit', timeZone: 'America/Sao_Paulo',
    }).formatToParts(new Date());
    const currentMonth = `${currentParts.find((part) => part.type === 'year')?.value}-${currentParts.find((part) => part.type === 'month')?.value}`;
    const selectedMonth = month ?? currentMonth;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(selectedMonth)) throw new BadRequestException('Mês de análise inválido');
    const year = Number(selectedMonth.slice(0, 4));
    const monthNumber = Number(selectedMonth.slice(5, 7));
    const nextYear = monthNumber === 12 ? year + 1 : year;
    const nextMonth = monthNumber === 12 ? 1 : monthNumber + 1;
    const startDate = new Date(`${selectedMonth}-01T00:00:00-03:00`);
    const endDate = new Date(`${nextYear}-${String(nextMonth).padStart(2, '0')}-01T00:00:00-03:00`);
    const todayLabel = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date());
    const todayStart = new Date(`${todayLabel}T00:00:00-03:00`);
    const dueSoonEnd = new Date(todayStart);
    dueSoonEnd.setDate(dueSoonEnd.getDate() + 8);
    const openPayableWhere: Prisma.AccountPayableWhereInput = { organizationId, deletedAt: null, status: { in: ['PENDING', 'PARTIAL', 'OVERDUE'] } };
    const [sales, stockPosition, receivables, projects, payablesDueSoon, payablesOverdue] = await Promise.all([
      this.prisma.sale.aggregate({ where: { organizationId, deletedAt: null, status: { in: ['PAID', 'COMPLETED'] }, createdAt: { gte: startDate, lt: endDate } }, _sum: { total: true }, _count: true }),
      this.prisma.stockItem.findMany({ where: { organizationId, deletedAt: null, product: { deletedAt: null }, warehouse: { status: 'ACTIVE' } }, select: { id: true, physical: true, reserved: true, minimumStock: true, lowStockAlertEnabled: true } }),
      this.prisma.accountReceivable.aggregate({ where: { organizationId, deletedAt: null, status: { in: ['PENDING', 'OVERDUE'] }, dueDate: { gte: startDate, lt: endDate } }, _sum: { amount: true } }),
      this.prisma.project.count({ where: { organizationId, status: 'IN_PROGRESS', AND: [{ OR: [{ startDate: null }, { startDate: { lt: endDate } }] }, { OR: [{ endDate: null }, { endDate: { gte: startDate } }] }] } }),
      this.prisma.accountPayable.count({ where: { ...openPayableWhere, dueDate: { gte: todayStart, lt: dueSoonEnd } } }),
      this.prisma.accountPayable.count({ where: { ...openPayableWhere, dueDate: { lt: todayStart } } }),
    ]);
    const lowStock = stockPosition.filter((item) => item.lowStockAlertEnabled && item.physical.minus(item.reserved).lte(item.minimumStock)).length;
    return { period: { month: selectedMonth, from: startDate.toISOString(), to: endDate.toISOString() }, sales, lowStock, receivables, activeProjects: projects, payables: { dueSoon: payablesDueSoon, overdue: payablesOverdue, dueSoonDays: 7 } };
  }

  private async softDeleteOperational(req: AuthenticatedRequest, entity: 'CashRegister' | 'Sale' | 'AccountReceivable' | 'AccountPayable' | 'Quote' | 'ServiceOrder' | 'Delivery', requestedIds: string[]) {
    const organizationId = req.auth!.organizationId;
    const where = { organizationId, id: { in: [...new Set(requestedIds)] }, deletedAt: null };
    return this.prisma.$transaction(async (tx) => {
      let rows: { id: string }[];
      if (entity === 'CashRegister') rows = await tx.cashRegister.findMany({ where, select: { id: true } });
      else if (entity === 'Sale') rows = await tx.sale.findMany({ where, select: { id: true } });
      else if (entity === 'AccountReceivable') rows = await tx.accountReceivable.findMany({ where, select: { id: true } });
      else if (entity === 'AccountPayable') rows = await tx.accountPayable.findMany({ where, select: { id: true } });
      else if (entity === 'Quote') rows = await tx.quote.findMany({ where, select: { id: true } });
      else if (entity === 'ServiceOrder') rows = await tx.serviceOrder.findMany({ where, select: { id: true } });
      else rows = await tx.delivery.findMany({ where, select: { id: true } });
      const ids = rows.map(({ id }) => id);
      if (ids.length === 0) return { deleted: 0 };
      const scoped = { organizationId, id: { in: ids }, deletedAt: null };
      if (entity === 'CashRegister') await tx.cashRegister.updateMany({ where: scoped, data: { deletedAt: new Date() } });
      else if (entity === 'Sale') await tx.sale.updateMany({ where: scoped, data: { deletedAt: new Date() } });
      else if (entity === 'AccountReceivable') await tx.accountReceivable.updateMany({ where: scoped, data: { deletedAt: new Date() } });
      else if (entity === 'AccountPayable') await tx.accountPayable.updateMany({ where: scoped, data: { deletedAt: new Date() } });
      else if (entity === 'Quote') await tx.quote.updateMany({ where: scoped, data: { deletedAt: new Date() } });
      else if (entity === 'ServiceOrder') await tx.serviceOrder.updateMany({ where: scoped, data: { deletedAt: new Date() } });
      else await tx.delivery.updateMany({ where: scoped, data: { deletedAt: new Date() } });
      await tx.auditLog.createMany({ data: ids.map((entityId) => ({ organizationId, actorUserId: req.auth!.userId, action: 'DELETE', entity, entityId, sessionId: req.auth!.sessionId })) });
      return { deleted: ids.length };
    });
  }
}
