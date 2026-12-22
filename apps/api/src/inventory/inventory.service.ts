import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

export function availableStock(physical: number, reserved: number) { return Math.max(0, physical - reserved); }

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async receive(organizationId: string, actorUserId: string, orderId: string, body: { receiptNumber: string; items: { itemId: string; quantity: string; lotCode: string; expiresAt?: string }[] }) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.purchaseOrder.findFirstOrThrow({ where: { id: orderId, organizationId }, include: { items: true } });
      if (!['APPROVED', 'PARTIALLY_RECEIVED'].includes(order.status)) throw new BadRequestException('Pedido não está aprovado para recebimento');
      const receipt = await tx.goodsReceipt.create({ data: { organizationId, purchaseOrderId: orderId, number: body.receiptNumber, receivedById: actorUserId } });
      for (const received of body.items) {
        const item = order.items.find(({ id }) => id === received.itemId);
        if (!item) throw new BadRequestException('Item não pertence ao pedido');
        const quantity = new Prisma.Decimal(received.quantity);
        if (quantity.lte(0) || item.received.plus(quantity).gt(item.quantity)) throw new BadRequestException('Quantidade de recebimento inválida');
        const stock = await tx.stockItem.upsert({
          where: { warehouseId_productId: { warehouseId: order.warehouseId, productId: item.productId } },
          create: { organizationId, warehouseId: order.warehouseId, productId: item.productId, physical: quantity },
          update: { physical: { increment: quantity }, version: { increment: 1 } },
        });
        const lot = await tx.stockLot.upsert({
          where: { stockItemId_code: { stockItemId: stock.id, code: received.lotCode } },
          create: { stockItemId: stock.id, code: received.lotCode, expiresAt: received.expiresAt ? new Date(received.expiresAt) : null, quantity, unitCost: item.unitCost },
          update: { quantity: { increment: quantity } },
        });
        await tx.stockMovement.create({ data: { organizationId, stockItemId: stock.id, lotId: lot.id, type: 'PURCHASE_IN', quantity, unitCost: item.unitCost, originType: 'GOODS_RECEIPT', originId: receipt.id, reason: 'Recebimento de compra', actorUserId } });
        await tx.purchaseOrderItem.update({ where: { id: item.id }, data: { received: { increment: quantity } } });
      }
      const remaining = await tx.purchaseOrderItem.count({ where: { purchaseOrderId: orderId, received: { lt: tx.purchaseOrderItem.fields.quantity } } });
      await tx.purchaseOrder.update({ where: { id: orderId }, data: { status: remaining === 0 ? 'RECEIVED' : 'PARTIALLY_RECEIVED' } });
      return receipt;
    });
  }
}
