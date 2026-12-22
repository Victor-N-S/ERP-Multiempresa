import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedRequest } from '../src/auth/session.guard';
import type { PrismaService } from '../src/database/prisma.service';
import { OperationsController } from '../src/operations/operations.controller';

describe('contas a pagar', () => {
  it('lista somente títulos ativos da empresa autenticada', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const prisma = { accountPayable: { findMany } } as unknown as PrismaService;
    const request = { auth: { organizationId: 'org-a' } } as unknown as AuthenticatedRequest;

    await new OperationsController(prisma).payables(request);

    expect(findMany).toHaveBeenCalledWith({ where: { organizationId: 'org-a', deletedAt: null }, orderBy: { dueDate: 'asc' } });
  });

  it('filtra os títulos pela data de vencimento', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const prisma = { accountPayable: { findMany } } as unknown as PrismaService;
    const request = { auth: { organizationId: 'org-a' } } as unknown as AuthenticatedRequest;
    const from = '2026-08-01T03:00:00.000Z';
    const to = '2026-09-01T02:59:59.999Z';

    await new OperationsController(prisma).payables(request, from, to);

    expect(findMany).toHaveBeenCalledWith({ where: { organizationId: 'org-a', deletedAt: null, dueDate: { gte: new Date(from), lte: new Date(to) } }, orderBy: { dueDate: 'asc' } });
  });

  it('edita título pendente com auditoria e sem reduzir abaixo do valor pago', async () => {
    const before = { id: 'payable-a', status: 'PENDING', description: 'Conta antiga', amount: new Prisma.Decimal(100), paidAmount: new Prisma.Decimal(20), dueDate: new Date('2026-08-10T12:00:00Z') };
    const after = { ...before, description: 'Conta atualizada', amount: new Prisma.Decimal(150), dueDate: new Date('2026-08-15T12:00:00Z') };
    const findFirstOrThrow = vi.fn().mockResolvedValue(before);
    const update = vi.fn<(args: { where: { id: string }; data: { status: string } }) => Promise<typeof after>>().mockResolvedValue(after);
    const auditCreate = vi.fn<(args: { data: { action: string; entity: string } }) => Promise<{ id: string }>>().mockResolvedValue({ id: 'audit-a' });
    const prisma = { $transaction: vi.fn((callback: (tx: unknown) => unknown) => callback({ accountPayable: { findFirstOrThrow, update }, supplier: { findFirstOrThrow: vi.fn() }, auditLog: { create: auditCreate } })) } as unknown as PrismaService;
    const request = { auth: { organizationId: 'org-a', userId: 'user-a', sessionId: 'session-a' } } as unknown as AuthenticatedRequest;

    const result = await new OperationsController(prisma).updatePayable(request, '11111111-1111-4111-8111-111111111111', { description: 'Conta atualizada', amount: '150.00', dueDate: '2026-08-15T12:00:00.000Z' });

    expect(findFirstOrThrow).toHaveBeenCalledWith({ where: { id: '11111111-1111-4111-8111-111111111111', organizationId: 'org-a', deletedAt: null } });
    expect(auditCreate.mock.calls[0]?.[0].data).toMatchObject({ action: 'UPDATE', entity: 'AccountPayable' });
    expect(result.description).toBe('Conta atualizada');
  });

  it('mantém a edição disponível para conta a pagar liquidada', async () => {
    const before = { id: 'payable-settled', status: 'SETTLED', description: 'Conta liquidada', amount: new Prisma.Decimal(100), paidAmount: new Prisma.Decimal(100), dueDate: new Date('2026-08-01T12:00:00Z') };
    const after = { ...before, description: 'Conta liquidada revisada' };
    const update = vi.fn<(args: { where: { id: string }; data: { status: string } }) => Promise<typeof after>>().mockResolvedValue(after);
    const prisma = { $transaction: vi.fn((callback: (tx: unknown) => unknown) => callback({ accountPayable: { findFirstOrThrow: vi.fn().mockResolvedValue(before), update }, supplier: { findFirstOrThrow: vi.fn() }, auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-b' }) } })) } as unknown as PrismaService;
    const request = { auth: { organizationId: 'org-a', userId: 'user-a', sessionId: 'session-a' } } as unknown as AuthenticatedRequest;

    await new OperationsController(prisma).updatePayable(request, '22222222-2222-4222-8222-222222222222', { description: 'Conta liquidada revisada', amount: '100.00', dueDate: '2026-08-01T12:00:00.000Z' });

    expect(update.mock.calls[0]?.[0].data.status).toBe('SETTLED');
  });

  it('mantém a edição disponível para conta a receber liquidada', async () => {
    const before = { id: 'receivable-settled', status: 'SETTLED', description: 'Entrada liquidada', amount: new Prisma.Decimal(80), receivedAmount: new Prisma.Decimal(80), dueDate: new Date('2026-08-01T12:00:00Z') };
    const after = { ...before, description: 'Entrada liquidada revisada' };
    const update = vi.fn<(args: { where: { id: string }; data: { status: string } }) => Promise<typeof after>>().mockResolvedValue(after);
    const prisma = { $transaction: vi.fn((callback: (tx: unknown) => unknown) => callback({ accountReceivable: { findFirstOrThrow: vi.fn().mockResolvedValue(before), update }, auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-c' }) } })) } as unknown as PrismaService;
    const request = { auth: { organizationId: 'org-a', userId: 'user-a', sessionId: 'session-a' } } as unknown as AuthenticatedRequest;

    await new OperationsController(prisma).updateReceivable(request, '33333333-3333-4333-8333-333333333333', { description: 'Entrada liquidada revisada', amount: '80.00', dueDate: '2026-08-01T12:00:00.000Z' });

    expect(update.mock.calls[0]?.[0].data.status).toBe('SETTLED');
  });
});
