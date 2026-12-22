import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedRequest } from '../src/auth/session.guard';
import type { PrismaService } from '../src/database/prisma.service';
import { ReportsController } from '../src/reports/reports.controller';

const request = { auth: { organizationId: 'org-a' } } as unknown as AuthenticatedRequest;
const decimal = (value: string) => ({ toFixed: () => value });
function responseMock() {
  const response = { type: vi.fn(), attachment: vi.fn(), send: vi.fn() };
  response.type.mockReturnValue(response); response.attachment.mockReturnValue(response); response.send.mockReturnValue(response);
  return response;
}

describe('Relatório financeiro CSV', () => {
  it('filtra pela organização e pelo período selecionado', async () => {
    const findMany = vi.fn().mockResolvedValue([{ occurredAt: new Date('2026-08-01T12:00:00Z'), direction: 'IN', description: 'Recebimento', amount: { toFixed: () => '30.00' }, originType: 'SALE', originId: 'sale-a', account: { code: 'CX', name: 'Caixa' } }]);
    const response = responseMock();
    await new ReportsController({ financialTransaction: { findMany } } as unknown as PrismaService).financialCsv(request, response as never, '2026-08-01T00:00:00Z', '2026-08-01T23:59:59Z');
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-a', direction: 'IN', occurredAt: { gte: new Date('2026-08-01T00:00:00Z'), lte: new Date('2026-08-01T23:59:59Z') } } }));
    expect(response.attachment).toHaveBeenCalledWith('contas-a-receber-2026-08-01-a-2026-08-01.csv');
    expect(response.send).toHaveBeenCalledWith(expect.stringContaining('Recebimento'));
  });

  it('rejeita período invertido', async () => {
    await expect(new ReportsController({} as PrismaService).financialCsv(request, {} as never, '2026-08-02', '2026-08-01')).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('Relatórios operacionais CSV em pt-BR', () => {
  const from = '2026-08-01T03:00:00.000Z';
  const to = '2026-09-01T02:59:59.999Z';

  it('exporta clientes ativos pelo período de cadastro', async () => {
    const findMany = vi.fn().mockResolvedValue([{ createdAt: new Date(from), name: 'Cliente teste', type: 'INDIVIDUAL', document: '000.000.000-00', email: 'cliente@example.com', phone: '(71) 99999-0000', status: 'ACTIVE' }]);
    const response = responseMock();
    await new ReportsController({ customer: { findMany } } as unknown as PrismaService).customersCsv(request, response as never, from, to);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-a', deletedAt: null, createdAt: { gte: new Date(from), lte: new Date(to) } } }));
    expect(response.attachment).toHaveBeenCalledWith('clientes-2026-08-01-a-2026-09-01.csv');
    expect(response.send).toHaveBeenCalledWith(expect.stringContaining('"Pessoa física"'));
  });

  it('exporta movimentações de estoque com rótulos e números brasileiros', async () => {
    const findMany = vi.fn().mockResolvedValue([{ createdAt: new Date('2026-08-02T12:00:00Z'), type: 'SALE', quantity: decimal('2.000'), unitCost: decimal('15.5000'), reason: 'Baixa da venda', originType: 'SALE', stockItem: { product: { name: 'Rosa vermelha' }, warehouse: { name: 'Depósito central' } }, lot: { code: 'LOTE-01' } }]);
    const response = responseMock();
    await new ReportsController({ stockMovement: { findMany } } as unknown as PrismaService).inventoryCsv(request, response as never, from, to);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-a', createdAt: { gte: new Date(from), lte: new Date(to) } } }));
    expect(response.attachment).toHaveBeenCalledWith('estoque-2026-08-01-a-2026-09-01.csv');
    expect(response.send).toHaveBeenCalledWith(expect.stringContaining('"Venda"'));
    expect(response.send).toHaveBeenCalledWith(expect.stringContaining('"2,000"'));
  });

  it('exporta sessões de caixa pelo período de abertura', async () => {
    const findMany = vi.fn().mockResolvedValue([{ openedAt: new Date(from), closedAt: new Date(to), openingAmount: decimal('100.00'), closingAmount: decimal('120.00'), cashRegister: { code: 'CX-01', name: 'Caixa principal' }, movements: [{ id: 'm1' }] }]);
    const response = responseMock();
    await new ReportsController({ cashSession: { findMany } } as unknown as PrismaService).cashCsv(request, response as never, from, to);
    expect(response.attachment).toHaveBeenCalledWith('caixas-2026-08-01-a-2026-09-01.csv');
    expect(response.send).toHaveBeenCalledWith(expect.stringContaining('"Fechado"'));
  });

  it('exporta orçamentos com situação traduzida', async () => {
    const findMany = vi.fn().mockResolvedValue([{ number: 'ORC-01', status: 'CONVERTED', total: decimal('800.00'), validUntil: new Date(to), versions: [{ createdAt: new Date(from) }] }]);
    const response = responseMock();
    await new ReportsController({ quote: { findMany } } as unknown as PrismaService).quotesCsv(request, response as never, from, to);
    expect(response.attachment).toHaveBeenCalledWith('orcamentos-2026-08-01-a-2026-09-01.csv');
    expect(response.send).toHaveBeenCalledWith(expect.stringContaining('"Convertido"'));
  });

  it('exporta ordens de serviço com situação traduzida', async () => {
    const findMany = vi.fn().mockResolvedValue([{ number: 'OS-01', status: 'COMPLETED', scheduledAt: new Date(from), workedMinutes: 90, materials: [] }]);
    const response = responseMock();
    await new ReportsController({ serviceOrder: { findMany } } as unknown as PrismaService).serviceOrdersCsv(request, response as never, from, to);
    expect(response.attachment).toHaveBeenCalledWith('ordens-de-servico-2026-08-01-a-2026-09-01.csv');
    expect(response.send).toHaveBeenCalledWith(expect.stringContaining('"Concluído"'));
  });

  it('exporta entregas com situação traduzida', async () => {
    const findMany = vi.fn().mockResolvedValue([{ recipient: 'Cliente de demonstração', phone: '(11) 99999-9999', status: 'ENTREGUE', scheduledAt: new Date(from), receivedBy: 'Pessoa responsável' }]);
    const response = responseMock();
    await new ReportsController({ delivery: { findMany } } as unknown as PrismaService).deliveriesCsv(request, response as never, from, to);
    expect(response.attachment).toHaveBeenCalledWith('entregas-2026-08-01-a-2026-09-01.csv');
    expect(response.send).toHaveBeenCalledWith(expect.stringContaining('"Entregue"'));
  });
});
