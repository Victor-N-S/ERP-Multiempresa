import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedRequest } from '../src/auth/session.guard';
import type { PrismaService } from '../src/database/prisma.service';
import { Prisma } from '@prisma/client';
import { OperationsController } from '../src/operations/operations.controller';

const request = { auth: { organizationId: 'org-a' } } as unknown as AuthenticatedRequest;

describe('Visão geral por mês e ano', () => {
  it('aplica o período brasileiro selecionado às métricas', async () => {
    const saleAggregate = vi.fn().mockResolvedValue({ _sum: { total: '100.00' }, _count: 1 });
    const receivableAggregate = vi.fn().mockResolvedValue({ _sum: { amount: '50.00' } });
    const stockFindMany = vi.fn().mockResolvedValue([
      { id: 'stock-1', physical: new Prisma.Decimal(7), reserved: new Prisma.Decimal(2), minimumStock: new Prisma.Decimal(5), lowStockAlertEnabled: true },
      { id: 'stock-2', physical: new Prisma.Decimal(8), reserved: new Prisma.Decimal(1), minimumStock: new Prisma.Decimal(10), lowStockAlertEnabled: false },
    ]);
    const projectCount = vi.fn().mockResolvedValue(3);
    const payableCount = vi.fn().mockResolvedValueOnce(2).mockResolvedValueOnce(4);
    const controller = new OperationsController({
      sale: { aggregate: saleAggregate }, stockItem: { findMany: stockFindMany },
      accountReceivable: { aggregate: receivableAggregate }, project: { count: projectCount },
      accountPayable: { count: payableCount },
    } as unknown as PrismaService);

    const result = await controller.dashboard(request, '2026-08');
    const startDate = new Date('2026-08-01T00:00:00-03:00');
    const endDate = new Date('2026-09-01T00:00:00-03:00');
    expect(saleAggregate).toHaveBeenCalledWith({ where: { organizationId: 'org-a', deletedAt: null, status: { in: ['PAID', 'COMPLETED'] }, createdAt: { gte: startDate, lt: endDate } }, _sum: { total: true }, _count: true });
    expect(receivableAggregate).toHaveBeenCalledWith({ where: { organizationId: 'org-a', deletedAt: null, status: { in: ['PENDING', 'OVERDUE'] }, dueDate: { gte: startDate, lt: endDate } }, _sum: { amount: true } });
    expect(result.period.month).toBe('2026-08');
    expect(result.lowStock).toBe(1);
    expect(result.activeProjects).toBe(3);
    expect(result.payables).toEqual({ dueSoon: 2, overdue: 4, dueSoonDays: 7 });
    expect(payableCount).toHaveBeenCalledTimes(2);
  });

  it('rejeita mês fora do padrão ano-mês', async () => {
    await expect(new OperationsController({} as PrismaService).dashboard(request, '08/2026')).rejects.toBeInstanceOf(BadRequestException);
  });
});
