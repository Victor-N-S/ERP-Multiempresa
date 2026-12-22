import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../src/auth/auth.service';
import type { AuthenticatedRequest } from '../src/auth/session.guard';
import type { PrismaService } from '../src/database/prisma.service';
import { OperationsController } from '../src/operations/operations.controller';

const request = { auth: { organizationId: 'org-a', userId: 'user-a', sessionId: 'session-a' } } as unknown as AuthenticatedRequest;

describe('critérios finais do MVP', () => {
  it('carrega papéis somente da organização presente na sessão', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const prisma = {
      session: { findFirst: vi.fn().mockResolvedValue({ id: 'session-a', userId: 'user-a', organizationId: 'org-a', user: { status: 'ACTIVE' } }) },
      userRole: { findMany },
    } as unknown as PrismaService;

    await new AuthService(prisma).authenticate('token-opaco');

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-a', role: { organizationId: 'org-a' } } }));
  });

  it('impede abrir duas sessões no mesmo caixa', async () => {
    const transaction = vi.fn((callback: (tx: unknown) => unknown) => callback({
      cashRegister: { findFirstOrThrow: vi.fn().mockResolvedValue({ id: 'register-a' }) },
      cashSession: { findFirst: vi.fn().mockResolvedValue({ id: 'already-open' }) },
    }));
    const controller = new OperationsController({ $transaction: transaction } as unknown as PrismaService);

    await expect(controller.openCash(request, '0d8a38f1-59bc-4e54-a99c-93604d19d370', { openingAmount: '100.00' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('converte orçamento em projeto e preserva vínculo por auditoria', async () => {
    const project = { id: 'project-a', code: 'PRJ-1' };
    const auditCreate = vi.fn().mockResolvedValue({});
    const quoteUpdate = vi.fn().mockResolvedValue({});
    const transaction = vi.fn((callback: (tx: unknown) => unknown) => callback({
      quote: { findFirstOrThrow: vi.fn().mockResolvedValue({ id: 'quote-a', customerId: 'customer-a', total: '500.00' }), update: quoteUpdate },
      project: { create: vi.fn().mockResolvedValue(project) },
      auditLog: { create: auditCreate },
    }));
    const controller = new OperationsController({ $transaction: transaction } as unknown as PrismaService);

    await expect(controller.convertQuote(request, '8e0c7e9e-7e7f-47ae-b99a-36add082e940', { projectCode: 'PRJ-1', projectName: 'Jardim' })).resolves.toEqual(project);
    expect(quoteUpdate).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'CONVERTED' } }));
    expect(auditCreate).toHaveBeenCalled();
  });
});
