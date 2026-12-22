import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedRequest } from '../src/auth/session.guard';
import type { PrismaService } from '../src/database/prisma.service';
import { CatalogController } from '../src/catalog/catalog.controller';

describe('edição auditável de cadastros', () => {
  it('edita o cliente somente dentro da empresa autenticada e registra auditoria', async () => {
    const findFirstOrThrow = vi.fn().mockResolvedValue({ id: 'customer-a', name: 'Nome antigo', document: null });
    const update = vi.fn().mockResolvedValue({ id: 'customer-a', name: 'Nome atualizado', document: null });
    const auditCreate = vi.fn<(args: { data: { organizationId: string; actorUserId: string; action: string; entity: string; entityId: string; before: unknown; after: unknown; sessionId: string } }) => Promise<{ id: string }>>().mockResolvedValue({ id: 'audit-a' });
    const prisma = { $transaction: vi.fn((callback: (tx: unknown) => unknown) => callback({ customer: { findFirstOrThrow, update }, auditLog: { create: auditCreate } })) } as unknown as PrismaService;
    const request = { auth: { organizationId: 'org-a', userId: 'user-a', sessionId: 'session-a' } } as unknown as AuthenticatedRequest;

    const result = await new CatalogController(prisma).updateCustomer(request, '11111111-1111-4111-8111-111111111111', { type: 'INDIVIDUAL', name: 'Nome atualizado' });

    expect(findFirstOrThrow).toHaveBeenCalledWith({ where: { id: '11111111-1111-4111-8111-111111111111', organizationId: 'org-a', deletedAt: null } });
    expect(update).toHaveBeenCalledWith({ where: { id: '11111111-1111-4111-8111-111111111111' }, data: { type: 'INDIVIDUAL', name: 'Nome atualizado' } });
    expect(auditCreate.mock.calls[0]?.[0].data).toMatchObject({ action: 'UPDATE', entity: 'Customer', entityId: '11111111-1111-4111-8111-111111111111' });
    expect(result.name).toBe('Nome atualizado');
  });
});
