import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedRequest } from '../src/auth/session.guard';
import type { PrismaService } from '../src/database/prisma.service';
import { OperationsController } from '../src/operations/operations.controller';

describe('exclusão lógica em lote', () => {
  it('limita a exclusão à empresa autenticada e registra auditoria', async () => {
    const findMany = vi.fn<(args: { where: { organizationId: string; id: { in: string[] }; deletedAt: null }; select: { id: boolean } }) => Promise<{ id: string }[]>>().mockResolvedValue([{ id: '11111111-1111-4111-8111-111111111111' }]);
    const updateMany = vi.fn<(args: { where: { organizationId: string; id: { in: string[] }; deletedAt: null }; data: { deletedAt: Date } }) => Promise<{ count: number }>>().mockResolvedValue({ count: 1 });
    const createMany = vi.fn<(args: { data: { organizationId: string; actorUserId: string; action: string; entity: string; entityId: string; sessionId: string }[] }) => Promise<{ count: number }>>().mockResolvedValue({ count: 1 });
    const prisma = {
      $transaction: vi.fn((callback: (tx: unknown) => unknown) => callback({
        quote: { findMany, updateMany }, auditLog: { createMany },
      })),
    } as unknown as PrismaService;
    const request = { auth: { organizationId: 'org-a', userId: 'user-a', sessionId: 'session-a' } } as unknown as AuthenticatedRequest;

    const result = await new OperationsController(prisma).deleteQuotes(request, { ids: ['11111111-1111-4111-8111-111111111111'] });

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-a', id: { in: ['11111111-1111-4111-8111-111111111111'] }, deletedAt: null } }));
    expect(updateMany.mock.calls[0]?.[0].where.organizationId).toBe('org-a');
    expect(updateMany.mock.calls[0]?.[0].data.deletedAt).toBeInstanceOf(Date);
    expect(createMany.mock.calls[0]?.[0].data[0]).toMatchObject({ action: 'DELETE', entity: 'Quote', entityId: '11111111-1111-4111-8111-111111111111' });
    expect(result).toEqual({ deleted: 1 });
  });
});
