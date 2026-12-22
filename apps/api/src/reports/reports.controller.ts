import { BadRequestException, Controller, Get, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { PermissionGuard, RequirePermissions } from '../auth/permissions';
import { PrismaService } from '../database/prisma.service';

function csvCell(value: string | number | bigint | null | undefined) {
  return `"${String(value ?? '').replaceAll('"', '""')}"`;
}

function parsePeriod(from?: string, to?: string) {
  if (!from || !to) throw new BadRequestException('Informe as datas inicial e final');
  const fromDate = new Date(from);
  const toDate = new Date(to);
  if (Number.isNaN(fromDate.valueOf()) || Number.isNaN(toDate.valueOf()) || fromDate > toDate) {
    throw new BadRequestException('Período inválido');
  }
  return { fromDate, toDate };
}

const statusLabels: Record<string, string> = {
  ACTIVE: 'Ativo', INACTIVE: 'Inativo', INDIVIDUAL: 'Pessoa física', COMPANY: 'Pessoa jurídica', DRAFT: 'Orçamento', SENT: 'Enviado', APPROVED: 'Aprovado',
  CONVERTED: 'Convertido', CANCELLED: 'Cancelado', RETURNED: 'Devolvido', PAID: 'Pago', COMPLETED: 'Concluído',
  PENDING: 'Pendente', OVERDUE: 'Vencido', SETTLED: 'Liquidado', SCHEDULED: 'Agendado', IN_PROGRESS: 'Em execução',
  PAUSED: 'Pausado', PLANNING: 'Planejamento', AGUARDANDO_SEPARACAO: 'Aguardando separação', ENTREGUE: 'Entregue',
  IN: 'Entrada', OUT: 'Saída', PURCHASE_RECEIPT: 'Recebimento de compra', SALE: 'Venda', SALE_REVERSAL: 'Estorno de venda',
  SERVICE_ORDER: 'Ordem de serviço', CASH: 'Caixa', RECEIVABLE: 'Conta a receber', PAYABLE: 'Conta a pagar',
  PURCHASE_IN: 'Entrada por compra', SALE_OUT: 'Saída por venda', SERVICE_OUT: 'Saída por ordem de serviço', LOSS_OUT: 'Saída por perda',
  ADJUSTMENT_IN: 'Entrada por ajuste', ADJUSTMENT_OUT: 'Saída por ajuste', RETURN_IN: 'Entrada por devolução', REVERSAL: 'Estorno',
  GOODS_RECEIPT: 'Recebimento de compra', SALE_CANCELLATION: 'Cancelamento de venda', ACCOUNT_RECEIVABLE: 'Conta a receber', ACCOUNT_PAYABLE: 'Conta a pagar',
  PARTIALLY_RECEIVED: 'Recebido parcialmente', RECEIVED: 'Recebido', AWAITING_PAYMENT: 'Aguardando pagamento', PARTIAL: 'Parcial',
  VALIDATING: 'Em validação', QUEUED: 'Na fila', PROCESSING: 'Em processamento', AUTHORIZED: 'Autorizado', REJECTED: 'Rejeitado',
  COMMUNICATION_ERROR: 'Erro de comunicação', CONTINGENCY: 'Contingência',
};

function ptLabel(value: string) {
  return statusLabels[value] ?? value.replaceAll('_', ' ').toLocaleLowerCase('pt-BR').replace(/^./, (letter) => letter.toLocaleUpperCase('pt-BR'));
}

function ptDate(value: Date | null | undefined) {
  if (!value) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short', timeStyle: 'medium', timeZone: 'America/Sao_Paulo',
  }).format(value);
}

function ptNumber(value: { toFixed(digits: number): string } | number, digits = 2) {
  const number = typeof value === 'number' ? value : Number(value.toFixed(digits));
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(number);
}

function periodFilename(prefix: string, fromDate: Date, toDate: Date) {
  return `${prefix}-${fromDate.toISOString().slice(0, 10)}-a-${toDate.toISOString().slice(0, 10)}.csv`;
}

function sendCsv(res: Response, filename: string, headers: string[], rows: Array<Array<string | number | bigint | null | undefined>>) {
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(';')).join('\n');
  res.type('text/csv; charset=utf-8').attachment(filename).send(`\ufeff${csv}`);
}

@ApiTags('Relatórios')
@Controller('reports')
@UseGuards(SessionGuard, PermissionGuard)
@RequirePermissions('reports.read')
export class ReportsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('customers.csv')
  @RequirePermissions('catalog.read')
  async customersCsv(@Req() req: AuthenticatedRequest, @Res() res: Response, @Query('from') from?: string, @Query('to') to?: string) {
    const { fromDate, toDate } = parsePeriod(from, to);
    const rows = await this.prisma.customer.findMany({ where: { organizationId: req.auth!.organizationId, deletedAt: null, createdAt: { gte: fromDate, lte: toDate } }, orderBy: { createdAt: 'asc' }, take: 10_000 });
    sendCsv(res, periodFilename('clientes', fromDate, toDate), ['Cadastro', 'Nome', 'Tipo', 'CPF/CNPJ', 'E-mail', 'Telefone', 'Situação'], rows.map((row) => [ptDate(row.createdAt), row.name, ptLabel(row.type), row.document ?? '', row.email ?? '', row.phone ?? '', ptLabel(row.status)]));
  }

  @Get('sales.csv')
  @RequirePermissions('sales.read')
  async salesCsv(@Req() req: AuthenticatedRequest, @Res() res: Response, @Query('from') from?: string, @Query('to') to?: string) {
    const { fromDate, toDate } = parsePeriod(from, to);
    const rows = await this.prisma.sale.findMany({ where: { organizationId: req.auth!.organizationId, deletedAt: null, createdAt: { gte: fromDate, lte: toDate } }, orderBy: { createdAt: 'desc' }, take: 10_000 });
    sendCsv(res, periodFilename('vendas', fromDate, toDate), ['Número', 'Situação', 'Total (R$)', 'Data do pedido', 'Data da entrega'], rows.map((row) => [row.number, ptLabel(row.status), ptNumber(row.total), ptDate(row.createdAt), row.deliveryDate ? ptDate(row.deliveryDate) : '']));
  }

  @Get('financial.csv')
  @RequirePermissions('finance.read')
  async financialCsv(@Req() req: AuthenticatedRequest, @Res() res: Response, @Query('from') from?: string, @Query('to') to?: string) {
    const { fromDate, toDate } = parsePeriod(from, to);
    const rows = await this.prisma.financialTransaction.findMany({ where: { organizationId: req.auth!.organizationId, direction: 'IN', occurredAt: { gte: fromDate, lte: toDate } }, include: { account: true }, orderBy: { occurredAt: 'asc' }, take: 10_000 });
    sendCsv(res, periodFilename('contas-a-receber', fromDate, toDate), ['Data', 'Tipo', 'Conta', 'Descrição', 'Valor (R$)', 'Origem', 'Identificador'], rows.map((row) => [ptDate(row.occurredAt), ptLabel(row.direction), `${row.account.code} - ${row.account.name}`, row.description, ptNumber(row.amount), ptLabel(row.originType), row.originId]));
  }

  @Get('inventory.csv')
  @RequirePermissions('inventory.read')
  async inventoryCsv(@Req() req: AuthenticatedRequest, @Res() res: Response, @Query('from') from?: string, @Query('to') to?: string) {
    const { fromDate, toDate } = parsePeriod(from, to);
    const rows = await this.prisma.stockMovement.findMany({
      where: { organizationId: req.auth!.organizationId, createdAt: { gte: fromDate, lte: toDate } },
      include: { stockItem: { include: { product: true, warehouse: true } }, lot: true }, orderBy: { createdAt: 'asc' }, take: 10_000,
    });
    sendCsv(res, periodFilename('estoque', fromDate, toDate), ['Data', 'Produto', 'Depósito', 'Lote', 'Movimentação', 'Quantidade', 'Custo unitário (R$)', 'Motivo', 'Origem'], rows.map((row) => [ptDate(row.createdAt), row.stockItem.product.name, row.stockItem.warehouse.name, row.lot?.code ?? '', ptLabel(row.type), ptNumber(row.quantity, 3), row.unitCost ? ptNumber(row.unitCost, 4) : '', row.reason, ptLabel(row.originType)]));
  }

  @Get('cash.csv')
  @RequirePermissions('cash.manage')
  async cashCsv(@Req() req: AuthenticatedRequest, @Res() res: Response, @Query('from') from?: string, @Query('to') to?: string) {
    const { fromDate, toDate } = parsePeriod(from, to);
    const rows = await this.prisma.cashSession.findMany({
      where: { organizationId: req.auth!.organizationId, openedAt: { gte: fromDate, lte: toDate } },
      include: { cashRegister: true, movements: true }, orderBy: { openedAt: 'asc' }, take: 10_000,
    });
    sendCsv(res, periodFilename('caixas', fromDate, toDate), ['Código', 'Caixa', 'Situação', 'Aberto em', 'Fechado em', 'Valor de abertura (R$)', 'Valor de fechamento (R$)', 'Movimentações'], rows.map((row) => [row.cashRegister.code, row.cashRegister.name, row.closedAt ? 'Fechado' : 'Aberto', ptDate(row.openedAt), ptDate(row.closedAt), ptNumber(row.openingAmount), row.closingAmount ? ptNumber(row.closingAmount) : '', row.movements.length]));
  }

  @Get('quotes.csv')
  @RequirePermissions('quotes.manage')
  async quotesCsv(@Req() req: AuthenticatedRequest, @Res() res: Response, @Query('from') from?: string, @Query('to') to?: string) {
    const { fromDate, toDate } = parsePeriod(from, to);
    const rows = await this.prisma.quote.findMany({
      where: { organizationId: req.auth!.organizationId, deletedAt: null, versions: { some: { createdAt: { gte: fromDate, lte: toDate } } } },
      include: { versions: { where: { createdAt: { gte: fromDate, lte: toDate } }, orderBy: { createdAt: 'asc' }, take: 1 } }, orderBy: { validUntil: 'asc' }, take: 10_000,
    });
    sendCsv(res, periodFilename('orcamentos', fromDate, toDate), ['Número', 'Situação', 'Total (R$)', 'Criado em', 'Validade'], rows.map((row) => [row.number, ptLabel(row.status), ptNumber(row.total), ptDate(row.versions[0]?.createdAt), ptDate(row.validUntil)]));
  }

  @Get('service-orders.csv')
  @RequirePermissions('service_orders.manage')
  async serviceOrdersCsv(@Req() req: AuthenticatedRequest, @Res() res: Response, @Query('from') from?: string, @Query('to') to?: string) {
    const { fromDate, toDate } = parsePeriod(from, to);
    const rows = await this.prisma.serviceOrder.findMany({ where: { organizationId: req.auth!.organizationId, deletedAt: null, scheduledAt: { gte: fromDate, lte: toDate } }, include: { materials: true }, orderBy: { scheduledAt: 'asc' }, take: 10_000 });
    sendCsv(res, periodFilename('ordens-de-servico', fromDate, toDate), ['Número', 'Situação', 'Agendamento', 'Minutos trabalhados', 'Materiais utilizados'], rows.map((row) => [row.number, ptLabel(row.status), ptDate(row.scheduledAt), row.workedMinutes, row.materials.length]));
  }

  @Get('deliveries.csv')
  @RequirePermissions('deliveries.manage')
  async deliveriesCsv(@Req() req: AuthenticatedRequest, @Res() res: Response, @Query('from') from?: string, @Query('to') to?: string) {
    const { fromDate, toDate } = parsePeriod(from, to);
    const rows = await this.prisma.delivery.findMany({ where: { organizationId: req.auth!.organizationId, deletedAt: null, scheduledAt: { gte: fromDate, lte: toDate } }, orderBy: { scheduledAt: 'asc' }, take: 10_000 });
    sendCsv(res, periodFilename('entregas', fromDate, toDate), ['Destinatário', 'Telefone', 'Situação', 'Agendamento', 'Recebido por'], rows.map((row) => [row.recipient, row.phone ?? '', ptLabel(row.status), ptDate(row.scheduledAt), row.receivedBy ?? '']));
  }

  @Get('stock-risk')
  async stockRisk(@Req() req: AuthenticatedRequest) {
    const expirationLimit = new Date(Date.now() + 7 * 86_400_000);
    const rows = await this.prisma.stockItem.findMany({ where: { organizationId: req.auth!.organizationId, deletedAt: null, product: { deletedAt: null }, OR: [{ lowStockAlertEnabled: true }, { lots: { some: { expiresAt: { lte: expirationLimit }, quantity: { gt: 0 } } } }] }, include: { product: true, lots: true }, take: 500 });
    return rows.filter((item) => (item.lowStockAlertEnabled && item.physical.minus(item.reserved).lte(item.minimumStock)) || item.lots.some((lot) => lot.expiresAt && lot.expiresAt <= expirationLimit && lot.quantity.gt(0)));
  }

  @Get('project-profitability')
  projects(@Req() req: AuthenticatedRequest) { return this.prisma.project.findMany({ where: { organizationId: req.auth!.organizationId }, select: { code: true, name: true, budgetedCost: true, actualCost: true, revenue: true, status: true }, take: 1000 }); }
}
