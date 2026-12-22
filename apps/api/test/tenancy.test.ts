import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { SessionGuard, type AuthenticatedRequest } from '../src/auth/session.guard';
import type { AuthService } from '../src/auth/auth.service';
import { CatalogController } from '../src/catalog/catalog.controller';
import type { PrismaService } from '../src/database/prisma.service';
import { InventoryService } from '../src/inventory/inventory.service';
import { InventoryController } from '../src/inventory/inventory.controller';

describe('isolamento multiempresa', () => {
  it('deriva a organização exclusivamente da sessão autenticada', async () => {
    const authenticate = vi.fn().mockResolvedValue({
      id: 'session-a',
      userId: 'user-a',
      organizationId: 'org-a',
      branchId: null,
      user: {
        status: 'ACTIVE',
        userRoles: [{ role: { permissions: [{ permission: { code: 'catalog.read' } }] } }],
      },
    });
    const request = { cookies: { alan_session: 'opaque-token' } } as unknown as AuthenticatedRequest;
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;

    await new SessionGuard({ authenticate } as unknown as AuthService).canActivate(context);

    expect(request.auth).toMatchObject({ organizationId: 'org-a', userId: 'user-a' });
    expect(request.auth?.permissions).toEqual(['catalog.read']);
  });

  it('aplica o organizationId da sessão nas listagens de catálogo', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const prisma = { customer: { findMany } } as unknown as PrismaService;
    const controller = new CatalogController(prisma);
    const requestA = { auth: { organizationId: 'org-a' } } as unknown as AuthenticatedRequest;
    const requestB = { auth: { organizationId: 'org-b' } } as unknown as AuthenticatedRequest;

    await controller.customers(requestA);
    await controller.customers(requestB);

    expect(findMany).toHaveBeenNthCalledWith(1, expect.objectContaining({ where: { organizationId: 'org-a', deletedAt: null } }));
    expect(findMany).toHaveBeenNthCalledWith(2, expect.objectContaining({ where: { organizationId: 'org-b', deletedAt: null } }));
  });

  it('não recebe pedido pertencente a outra organização', async () => {
    const findFirstOrThrow = vi.fn().mockRejectedValue(new Error('Pedido não encontrado'));
    const transaction = vi.fn((callback: (tx: unknown) => unknown) => callback({
      purchaseOrder: { findFirstOrThrow },
    }));
    const service = new InventoryService({ $transaction: transaction } as unknown as PrismaService);

    await expect(service.receive('org-a', 'user-a', 'order-from-org-b', {
      receiptNumber: 'REC-1',
      items: [{ itemId: 'item-b', quantity: '1', lotCode: 'LOT-1' }],
    })).rejects.toThrow('Pedido não encontrado');

    expect(findFirstOrThrow).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'order-from-org-b', organizationId: 'org-a' },
    }));
  });

  it('rejeita compra que referencia cadastro de outra organização', async () => {
    const create = vi.fn();
    const transaction = vi.fn((callback: (tx: unknown) => unknown) => callback({
      warehouse: { findFirst: vi.fn().mockResolvedValue(null) },
      supplier: { findFirst: vi.fn().mockResolvedValue({ id: 'supplier-b' }) },
      product: { count: vi.fn().mockResolvedValue(1) },
      purchaseOrder: { create },
    }));
    const prisma = { $transaction: transaction } as unknown as PrismaService;
    const controller = new InventoryController(prisma, {} as InventoryService);
    const request = { auth: { organizationId: 'org-a' } } as unknown as AuthenticatedRequest;

    await expect(controller.purchase(request, {
      warehouseId: 'warehouse-b', supplierId: 'supplier-b', number: 'PO-1',
      items: [{ productId: 'product-b', quantity: '1', unitCost: '10' }],
    })).rejects.toThrow('Referência de outra organização');
    expect(create).not.toHaveBeenCalled();
  });
});
