'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';

type UserProfile = { id: string; name: string; email: string; birthDate: string | null; profileImage: string | null };
type Auth = { userId: string; organizationId: string; branchId: string | null; permissions: string[]; user: UserProfile };
type Organization = { legalName: string; tradeName?: string; branches: { id: string; name: string }[] };
type Dashboard = { period: { month: string; from: string; to: string }; sales: { _sum: { total: string | null }; _count: number }; lowStock: number; receivables: { _sum: { amount: string | null } }; activeProjects: number; payables: { dueSoon: number; overdue: number; dueSoonDays: number } };
type Row = Record<string, unknown>;
type Section = 'overview' | 'customers' | 'suppliers' | 'products' | 'stock' | 'sales' | 'new-sale' | 'edit-sale' | 'cash' | 'finance' | 'payables' | 'quotes' | 'services' | 'team' | 'audit' | 'reports';
type StockOption = { id: string; physical: string; reserved: string; minimumStock: string; lowStockAlertEnabled: boolean; warehouse: { id: string; name: string; branchId: string }; product: { id: string; sku: string; name: string; salePrice: string; averageCost: string } };
type StockRiskItem = { id: string; physical: string; reserved: string; minimumStock: string; lowStockAlertEnabled: boolean; product: { id: string; sku: string; name: string }; lots: { id: string; code: string; expiresAt: string | null; quantity: string }[] };
type ProductOption = { id: string; sku: string; name: string; kind?: string; status?: string };
type WarehouseOption = { id: string; name: string; branchId: string };
type CustomerOption = { id: string; name: string; document?: string };
type SupplierOption = { id: string; name: string; document?: string };
type CashRegisterOption = { id: string; name: string; branchId: string; sessions: { id: string; closedAt: string | null }[] };
type SaleFormItem = { productId: string; quantity: string; unitPrice: string; unitCost: string };
type SaleRecord = { id: string; branchId: string; warehouseId: string; customerId?: string | null; cashSessionId?: string | null; number: string; status: string; subtotal: string; discount: string; total: string; deliveryDate?: string | null; createdAt: string; items: (SaleFormItem & { id: string; total: string })[]; payments: { id: string; method: string; amount: string; installments: number }[] };
type ModalKind = 'customer' | 'supplier' | 'product' | 'stock' | 'cash' | 'receivable' | 'payable' | 'quote' | 'service';

const navigation: { id: Section; label: string; icon: string; permission: string }[] = [
  { id: 'overview', label: 'Visão geral', icon: '⌂', permission: 'dashboard.read' },
  { id: 'sales', label: 'Vendas e PDV', icon: '◈', permission: 'sales.read' },
  { id: 'customers', label: 'Clientes', icon: '◎', permission: 'catalog.read' },
  { id: 'products', label: 'Produtos', icon: '◇', permission: 'catalog.read' },
  { id: 'stock', label: 'Estoque', icon: '▦', permission: 'inventory.read' },
  { id: 'suppliers', label: 'Fornecedores', icon: '▱', permission: 'catalog.read' },
  { id: 'cash', label: 'Caixas', icon: '▣', permission: 'cash.manage' },
  { id: 'finance', label: 'Contas a receber', icon: '↗', permission: 'finance.read' },
  { id: 'payables', label: 'Contas a pagar', icon: '↓', permission: 'finance.read' },
  { id: 'quotes', label: 'Orçamentos', icon: '≡', permission: 'quotes.manage' },
  { id: 'services', label: 'Ordens de serviço', icon: '✦', permission: 'service_orders.manage' },
  { id: 'team', label: 'Equipe e perfis', icon: '♙', permission: 'user.manage' },
  { id: 'audit', label: 'Auditoria', icon: '◉', permission: 'audit.read' },
  { id: 'reports', label: 'Relatórios', icon: '▤', permission: 'reports.read' },
];

const sectionConfig: Partial<Record<Section, { title: string; description: string; endpoint: string; columns: { key: string; label: string }[] }>> = {
  customers: { title: 'Clientes', description: 'Pessoas e empresas atendidas.', endpoint: '/catalog/customers', columns: [{ key: 'name', label: 'Nome' }, { key: 'type', label: 'Tipo' }, { key: 'document', label: 'Documento' }, { key: 'phone', label: 'Telefone' }] },
  suppliers: { title: 'Fornecedores', description: 'Parceiros de produtos e insumos.', endpoint: '/catalog/suppliers', columns: [{ key: 'name', label: 'Nome' }, { key: 'document', label: 'Documento' }, { key: 'email', label: 'E-mail' }, { key: 'status', label: 'Status' }] },
  products: { title: 'Produtos', description: 'Itens simples, compostos e serviços.', endpoint: '/catalog/products', columns: [{ key: 'sku', label: 'SKU' }, { key: 'name', label: 'Produto' }, { key: 'kind', label: 'Tipo' }, { key: 'salePrice', label: 'Preço' }] },
  stock: { title: 'Estoque', description: 'Saldo físico, reservado e disponível por depósito.', endpoint: '/inventory/stock', columns: [{ key: 'product.name', label: 'Produto' }, { key: 'warehouse.name', label: 'Depósito' }, { key: 'physical', label: 'Físico' }, { key: 'reserved', label: 'Reservado' }] },
  sales: { title: 'Vendas e PDV', description: 'Vendas, pagamentos e entregas vinculadas.', endpoint: '/operations/sales', columns: [{ key: 'number', label: 'Número' }, { key: 'status', label: 'Status' }, { key: 'total', label: 'Total' }, { key: 'createdAt', label: 'Data' }] },
  cash: { title: 'Caixas', description: 'Aberturas e fechamentos das operações de caixa.', endpoint: '/operations/cash/registers', columns: [{ key: 'code', label: 'Código' }, { key: 'name', label: 'Caixa' }, { key: 'sessions.0.openingAmount', label: 'Última abertura' }, { key: 'sessions.0.closedAt', label: 'Fechado em' }] },
  finance: { title: 'Contas a receber', description: 'Registra somente as entradas da empresa.', endpoint: '/operations/finance/receivables', columns: [{ key: 'description', label: 'Descrição' }, { key: 'amount', label: 'Valor' }, { key: 'receivedAmount', label: 'Recebido' }, { key: 'status', label: 'Status' }, { key: 'dueDate', label: 'Vencimento' }] },
  payables: { title: 'Contas a pagar', description: 'Registra todas as saídas da empresa.', endpoint: '/operations/finance/payables', columns: [{ key: 'description', label: 'Descrição' }, { key: 'amount', label: 'Valor' }, { key: 'paidAmount', label: 'Pago' }, { key: 'status', label: 'Status' }, { key: 'dueDate', label: 'Vencimento' }] },
  quotes: { title: 'Orçamentos', description: 'Propostas versionadas e conversão em projeto.', endpoint: '/operations/quotes', columns: [{ key: 'number', label: 'Número' }, { key: 'status', label: 'Status' }, { key: 'total', label: 'Total' }, { key: 'validUntil', label: 'Validade' }] },
  services: { title: 'Ordens de serviço', description: 'Agenda, execução e materiais consumidos.', endpoint: '/operations/service-orders', columns: [{ key: 'number', label: 'Número' }, { key: 'status', label: 'Status' }, { key: 'scheduledAt', label: 'Agendamento' }, { key: 'workedMinutes', label: 'Minutos' }] },
  audit: { title: 'Auditoria', description: 'Trilha imutável das operações sensíveis.', endpoint: '/administration/audit', columns: [{ key: 'createdAt', label: 'Data' }, { key: 'action', label: 'Ação' }, { key: 'entity', label: 'Entidade' }, { key: 'entityId', label: 'Identificador' }] },
};

const sectionExports: Partial<Record<Section, { title: string; description: string; endpoint: string; prefix: string; details: string }>> = {
  customers: { title: 'Exportar clientes por período', description: 'Escolha o período de cadastro dos clientes que deseja baixar.', endpoint: '/reports/customers.csv', prefix: 'clientes', details: 'O arquivo inclui cadastro, nome, tipo, CPF/CNPJ, e-mail, telefone e situação.' },
  stock: { title: 'Exportar movimentações de estoque', description: 'Escolha o período para baixar entradas, saídas e estornos.', endpoint: '/reports/inventory.csv', prefix: 'estoque', details: 'O arquivo inclui produto, depósito, lote, movimentação, quantidade, custo, motivo e origem.' },
  cash: { title: 'Exportar sessões de caixa', description: 'Escolha o período de abertura das sessões que deseja analisar.', endpoint: '/reports/cash.csv', prefix: 'caixas', details: 'O arquivo inclui caixa, situação, abertura, fechamento, valores e quantidade de movimentações.' },
  quotes: { title: 'Exportar orçamentos por período', description: 'Escolha o período de criação ou revisão dos orçamentos.', endpoint: '/reports/quotes.csv', prefix: 'orcamentos', details: 'O arquivo inclui número, situação, valor total, data de criação e validade.' },
  services: { title: 'Exportar ordens de serviço', description: 'Escolha o período de agendamento das ordens de serviço.', endpoint: '/reports/service-orders.csv', prefix: 'ordens-de-servico', details: 'O arquivo inclui número, situação, agendamento, minutos trabalhados e materiais utilizados.' },
};

const editModalBySection: Partial<Record<Section, ModalKind>> = { customers: 'customer', suppliers: 'supplier', products: 'product', cash: 'cash', finance: 'receivable', payables: 'payable', quotes: 'quote', services: 'service' };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, { ...init, credentials: 'include', headers: { 'Content-Type': 'application/json', ...init?.headers } });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({})) as { message?: string | string[] };
    throw new Error(Array.isArray(payload.message) ? payload.message.join(', ') : payload.message ?? `Erro HTTP ${response.status}`);
  }
  return response.json() as Promise<T>;
}

function readPath(row: Row, path: string): unknown {
  return path.split('.').reduce<unknown>((value, key) => value && typeof value === 'object' ? (value as Row)[key] : undefined, row);
}

const ptBrLabels: Record<string, string> = {
  ACTIVE: 'Ativo', INACTIVE: 'Inativo', BLOCKED: 'Bloqueado', INDIVIDUAL: 'Pessoa física', COMPANY: 'Pessoa jurídica',
  SIMPLE: 'Simples', COMPOSITE: 'Composto', SERVICE: 'Serviço', DRAFT: 'Orçamento', SENT: 'Enviado', APPROVED: 'Aprovado',
  CONVERTED: 'Convertido', CANCELLED: 'Cancelado', RETURNED: 'Devolvido', PAID: 'Pago', COMPLETED: 'Concluído',
  PENDING: 'Pendente', OVERDUE: 'Vencido', SETTLED: 'Liquidado', SCHEDULED: 'Agendado', IN_PROGRESS: 'Em execução',
  PAUSED: 'Pausado', PLANNING: 'Planejamento', AGUARDANDO_SEPARACAO: 'Aguardando separação', ENTREGUE: 'Entregue',
  IN: 'Entrada', OUT: 'Saída', PIX: 'Pix', CASH: 'Dinheiro', CREDIT_CARD: 'Cartão de crédito', DEBIT_CARD: 'Cartão de débito',
  PURCHASE_RECEIPT: 'Recebimento de compra', SALE: 'Venda', SALE_REVERSAL: 'Estorno de venda', SERVICE_ORDER: 'Ordem de serviço',
  PURCHASE_IN: 'Entrada por compra', SALE_OUT: 'Saída por venda', SERVICE_OUT: 'Saída por ordem de serviço', LOSS_OUT: 'Saída por perda',
  ADJUSTMENT_IN: 'Entrada por ajuste', ADJUSTMENT_OUT: 'Saída por ajuste', RETURN_IN: 'Entrada por devolução', REVERSAL: 'Estorno',
  GOODS_RECEIPT: 'Recebimento de compra', SALE_CANCELLATION: 'Cancelamento de venda', ACCOUNT_RECEIVABLE: 'Conta a receber', ACCOUNT_PAYABLE: 'Conta a pagar',
  PARTIALLY_RECEIVED: 'Recebido parcialmente', RECEIVED: 'Recebido', AWAITING_PAYMENT: 'Aguardando pagamento', PARTIAL: 'Parcial',
  VALIDATING: 'Em validação', QUEUED: 'Na fila', PROCESSING: 'Em processamento', AUTHORIZED: 'Autorizado', REJECTED: 'Rejeitado',
  COMMUNICATION_ERROR: 'Erro de comunicação', CONTINGENCY: 'Contingência', CREATE: 'Criação', UPDATE: 'Atualização', DELETE: 'Exclusão', OPEN: 'Abertura',
  CLOSE: 'Fechamento', COMPLETE: 'Conclusão', CONVERT: 'Conversão', Organization: 'Empresa', User: 'Usuário', UserProfile: 'Perfil do usuário', UserPassword: 'Senha do usuário', CashSession: 'Sessão de caixa',
  Sale: 'Venda', Quote: 'Orçamento', Delivery: 'Entrega', Customer: 'Cliente', Supplier: 'Fornecedor', Product: 'Produto', StockItem: 'Item de estoque', CashRegister: 'Caixa', AccountReceivable: 'Conta a receber', AccountPayable: 'Conta a pagar', ServiceOrder: 'Ordem de serviço',
  true: 'Sim', false: 'Não',
};

function currentMonthPtBr() {
  const parts = new Intl.DateTimeFormat('pt-BR', { year: 'numeric', month: '2-digit', timeZone: 'America/Sao_Paulo' }).formatToParts(new Date());
  return `${parts.find((part) => part.type === 'year')?.value}-${parts.find((part) => part.type === 'month')?.value}`;
}

function profileInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return `${parts[0]?.[0] ?? 'U'}${parts.length > 1 ? parts.at(-1)?.[0] ?? '' : ''}`.toUpperCase();
}

async function prepareProfileImage(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Escolha uma imagem JPEG, PNG ou WebP.');
  if (file.size > 5 * 1024 * 1024) throw new Error('A imagem original deve ter no máximo 5 MB.');
  const bitmap = await createImageBitmap(file);
  const render = (limit: number, quality: number) => {
    const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Não foi possível processar a imagem.');
    context.fillStyle = '#f5f1e8'; context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  };
  try {
    let result = render(320, 0.82);
    if (result.length > 90_000) result = render(200, 0.7);
    if (result.length > 90_000) throw new Error('Não foi possível reduzir a foto para o tamanho permitido.');
    return result;
  } finally { bitmap.close(); }
}

function display(value: unknown, key: string) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  const scalar = typeof value === 'string' ? value : typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean' ? value.toString() : '—';
  if (key.toLowerCase().includes('date') || key.endsWith('At') || key.endsWith('Until')) {
    const date = new Date(scalar);
    if (!Number.isNaN(date.valueOf())) return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(date);
  }
  if (['total', 'amount', 'salePrice', 'receivedAmount', 'paidAmount', 'openingAmount'].some((part) => key.includes(part))) return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value));
  return ptBrLabels[scalar] ?? scalar.replaceAll('_', ' ');
}

export default function Home() {
  const [auth, setAuth] = useState<Auth | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [dashboardMonth, setDashboardMonth] = useState(currentMonthPtBr);
  const [section, setSection] = useState<Section>('overview');
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState<ModalKind | null>(null);
  const [editingRow, setEditingRow] = useState<Row | null>(null);
  const [editingStock, setEditingStock] = useState<StockOption | null>(null);
  const [detailSale, setDetailSale] = useState<SaleRecord | null>(null);
  const [editingSale, setEditingSale] = useState<SaleRecord | null>(null);
  const [replicatingSale, setReplicatingSale] = useState<SaleRecord | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem('flora-alan-theme');
    const resolved = saved === 'dark' || saved === 'light' ? saved : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    setTheme(resolved);
    document.documentElement.dataset.theme = resolved;
  }, []);

  const loadSession = useCallback(async () => {
    try {
      const current = await api<Auth>('/auth/me');
      setAuth(current);
      const [org, metrics] = await Promise.all([api<Organization>('/organization/current'), api<Dashboard>(`/operations/dashboard?month=${dashboardMonth}`)]);
      setOrganization(org); setDashboard(metrics);
    } catch { setAuth(null); }
    finally { setLoading(false); }
  }, [dashboardMonth]);

  useEffect(() => { void loadSession(); }, [loadSession]);

  useEffect(() => {
    const config = sectionConfig[section];
    if (!auth || !config) return;
    setLoading(true); setError('');
    void api<Row[]>(config.endpoint).then(setRows).catch((reason: Error) => setError(reason.message)).finally(() => setLoading(false));
  }, [auth, section]);

  const allowedNavigation = useMemo(() => navigation.filter((item) => auth?.permissions.includes(item.permission)), [auth]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setLoading(true);
    const data = new FormData(event.currentTarget);
    try {
      await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: data.get('email'), password: data.get('password') }) });
      await loadSession();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível entrar.'); setLoading(false); }
  }

  async function logout() { setProfileMenuOpen(false); await api('/auth/logout', { method: 'POST' }); setAuth(null); setOrganization(null); setDashboard(null); }

  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next); document.documentElement.dataset.theme = next; window.localStorage.setItem('flora-alan-theme', next);
  }

  async function deleteRows(target: Section, ids: string[]) {
    const endpoint = sectionConfig[target]?.endpoint;
    if (!endpoint || target === 'audit') throw new Error('Esta área não permite exclusão.');
    setError('');
    try {
      const result = await api<{ deleted: number }>(endpoint, { method: 'DELETE', body: JSON.stringify({ ids }) });
      setRows(await api<Row[]>(endpoint));
      setDashboard(await api<Dashboard>(`/operations/dashboard?month=${dashboardMonth}`));
      return result.deleted;
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Não foi possível excluir os itens selecionados.';
      setError(message); throw new Error(message);
    }
  }

  async function saveEntity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!modal) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const field = (name: string) => typeof data[name] === 'string' ? data[name] : '';
    const endpoints: Record<ModalKind, string> = { customer: '/catalog/customers', supplier: '/catalog/suppliers', product: '/catalog/products', stock: '/inventory/stock', cash: '/operations/cash/registers', receivable: '/operations/finance/receivables', payable: '/operations/finance/payables', quote: '/operations/quotes', service: '/operations/service-orders' };
    const endpoint = endpoints[modal];
    const body = modal === 'product' ? { sku: data.sku, name: data.name, kind: data.kind, unit: 'UN', salePrice: data.salePrice }
      : modal === 'customer' || modal === 'supplier' ? { type: data.type, name: data.name, document: data.document || undefined, email: data.email || undefined, phone: data.phone || undefined }
      : modal === 'stock' ? { warehouseId: data.warehouseId, productId: data.productId, quantity: data.quantity, minimumStock: data.minimumStock, lowStockAlertEnabled: data.lowStockAlertEnabled === 'on' }
      : modal === 'cash' ? { branchId: data.branchId, code: data.code, name: data.name }
      : modal === 'receivable' ? { description: data.description, amount: data.amount, dueDate: new Date(field('dueDate')).toISOString() }
      : modal === 'payable' ? { ...(data.supplierId && { supplierId: data.supplierId }), ...(!editingRow && { originType: 'MANUAL', originId: `MANUAL-${Date.now()}` }), description: data.description, amount: data.amount, dueDate: new Date(field('dueDate')).toISOString() }
      : modal === 'quote' ? { customerId: data.customerId, number: data.number, validUntil: new Date(field('validUntil')).toISOString(), total: data.total, snapshot: { descricao: data.description || 'Orçamento cadastrado pelo ERP' } }
      : { customerId: data.customerId, projectId: typeof editingRow?.projectId === 'string' ? editingRow.projectId : undefined, number: data.number, scheduledAt: new Date(field('scheduledAt')).toISOString(), address: { logradouro: data.address } };
    try {
      const editingId = typeof editingRow?.id === 'string' ? editingRow.id : null;
      await api(editingId ? `${endpoint}/${editingId}` : endpoint, { method: editingId ? 'PATCH' : 'POST', body: JSON.stringify(body) }); setModal(null); setEditingRow(null); setSection(section);
      const config = sectionConfig[section]; if (config) setRows(await api<Row[]>(config.endpoint));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Erro ao salvar.'); }
  }

  if (loading && !auth) return <div className="splash"><div className="logo-mark">FA</div><span>Preparando seu ambiente…</span></div>;

  if (!auth) return <main className="login-page">
    <section className="login-story"><div className="logo"><span className="logo-mark">FA</span><b>Flora Alan</b></div><div><p className="kicker">Gestão que floresce com você</p><h1>Controle sua operação inteira, do vaso ao jardim.</h1><p>Vendas, estoque, serviços, projetos e financeiro em um só lugar.</p></div><small>Ambiente local de demonstração • Emissão fiscal em homologação</small></section>
    <section className="login-panel"><form className="login-card" onSubmit={login}><div><span className="mobile-brand">Flora Alan</span><h2>Bem-vindo de volta</h2><p>Entre com sua conta para continuar.</p></div><label>E-mail<input name="email" type="email" defaultValue="admin@alan.local" autoComplete="username" required /></label><label>Senha<input name="password" type="password" defaultValue="Alan@123456" autoComplete="current-password" minLength={8} required /></label>{error && <div className="alert error" role="alert">{error}</div>}<button className="primary" disabled={loading}>{loading ? 'Entrando…' : 'Entrar no ERP'}</button><p className="hint">Use apenas as credenciais fictícias neste ambiente.</p></form></section>
  </main>;

  const config = sectionConfig[section];
  return <main className="app-shell">
    <aside className={menuOpen ? 'sidebar open' : 'sidebar'}>
      <div className="logo"><span className="logo-mark">FA</span><b>Flora Alan</b></div>
      <nav>{allowedNavigation.map((item) => <button key={item.id} className={section === item.id ? 'active' : ''} onClick={() => { setSection(item.id); setMenuOpen(false); }}><span>{item.icon}</span>{item.label}</button>)}</nav>
      <div className="sidebar-footer"><span>Ambiente</span><strong><i /> Desenvolvimento</strong></div>
    </aside>
    <section className="workspace">
      <header className="topbar"><button className="menu-button" onClick={() => setMenuOpen(!menuOpen)}>☰</button><div><span className="breadcrumb">ERP / {section === 'new-sale' ? 'Vendas e PDV / Novo pedido' : section === 'edit-sale' ? 'Vendas e PDV / Editar orçamento' : navigation.find((item) => item.id === section)?.label}</span><strong>{organization?.tradeName ?? organization?.legalName}</strong></div><div className="top-actions"><button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={`Ativar modo ${theme === 'light' ? 'escuro' : 'claro'}`} title={`Ativar modo ${theme === 'light' ? 'escuro' : 'claro'}`}><span>{theme === 'light' ? '◐' : '☀'}</span><b>{theme === 'light' ? 'Escuro' : 'Claro'}</b></button><span className="status-pill">Homologação</span><div className="profile-menu-wrap"><button className="avatar" type="button" onClick={() => setProfileMenuOpen((open) => !open)} aria-label="Abrir menu do perfil" aria-expanded={profileMenuOpen}>{auth.user.profileImage ? <img src={auth.user.profileImage} alt="" /> : profileInitials(auth.user.name)}</button>{profileMenuOpen && <><div className="profile-menu-backdrop" onClick={() => setProfileMenuOpen(false)} /><div className="profile-menu" role="menu"><div className="profile-menu-user"><span className="profile-menu-avatar">{auth.user.profileImage ? <img src={auth.user.profileImage} alt="" /> : profileInitials(auth.user.name)}</span><div><strong>{auth.user.name}</strong><small>{auth.user.email}</small></div></div><button type="button" role="menuitem" onClick={() => { setProfileMenuOpen(false); setProfileModalOpen(true); }}><span>♙</span><div><b>Editar perfil</b><small>Dados pessoais e senha</small></div></button><button className="profile-logout" type="button" role="menuitem" onClick={() => void logout()}><span>↪</span><div><b>Sair</b><small>Encerrar esta sessão</small></div></button></div></>}</div></div></header>
      <div className="page">
        {section === 'overview' && <Overview dashboard={dashboard} month={dashboardMonth} organization={organization} profileName={auth.user.name} onMonthChange={setDashboardMonth} onNavigate={setSection} onNewSale={() => setSection('new-sale')} />}
        {config && section !== 'sales' && section !== 'finance' && <DataSection section={section} config={config} rows={rows} loading={loading} error={error} onDelete={section === 'audit' ? undefined : (ids) => deleteRows(section, ids)} onEditStock={(row) => setEditingStock(row as StockOption)} onEdit={(row) => { const kind = editModalBySection[section]; if (kind) { setEditingRow(row); setModal(kind); } }} onNew={['customers', 'suppliers', 'products', 'stock', 'cash', 'payables', 'quotes', 'services'].includes(section) ? () => { setEditingRow(null); setModal(section === 'customers' ? 'customer' : section === 'suppliers' ? 'supplier' : section === 'products' ? 'product' : section === 'payables' ? 'payable' : section === 'quotes' ? 'quote' : section === 'services' ? 'service' : section as 'stock' | 'cash'); } : undefined} />}
        {section === 'sales' && <SalesSection rows={rows as SaleRecord[]} loading={loading} error={error} onDelete={(ids) => deleteRows('sales', ids)} onNew={() => { setReplicatingSale(null); setSection('new-sale'); }} onDetails={setDetailSale} onEdit={(sale) => { setEditingSale(sale); setSection('edit-sale'); }} onReplicate={(sale) => { setReplicatingSale(sale); setSection('new-sale'); }} />}
        {section === 'finance' && config && <FinanceSection config={config} rows={rows} loading={loading} error={error} onDelete={(ids) => deleteRows('finance', ids)} onEdit={(row) => { setEditingRow(row); setModal('receivable'); }} />}
        {section === 'new-sale' && <NewSaleSection auth={auth} organization={organization} {...(replicatingSale ? { initialSale: replicatingSale, replicate: true } : {})} onCancel={() => { setReplicatingSale(null); setSection('sales'); }} onCreated={async () => { setDashboard(await api<Dashboard>(`/operations/dashboard?month=${dashboardMonth}`)); setReplicatingSale(null); setSection('sales'); }} />}
        {section === 'edit-sale' && editingSale && <NewSaleSection auth={auth} organization={organization} initialSale={editingSale} onCancel={() => setSection('sales')} onCreated={async () => { setDashboard(await api<Dashboard>(`/operations/dashboard?month=${dashboardMonth}`)); setEditingSale(null); setSection('sales'); }} />}
        {section === 'team' && <TeamSection />}
        {section === 'reports' && <ReportsSection />}
      </div>
    </section>
    {modal && <EntityModal kind={modal} organization={organization} initialRow={editingRow} onClose={() => { setModal(null); setEditingRow(null); }} onSubmit={saveEntity} />}
    {editingStock && <StockAdjustmentModal stock={editingStock} onClose={() => setEditingStock(null)} onSaved={async () => { setEditingStock(null); setRows(await api<Row[]>('/inventory/stock')); setDashboard(await api<Dashboard>(`/operations/dashboard?month=${dashboardMonth}`)); }} />}
    {detailSale && <SaleDetailsModal sale={detailSale} onClose={() => setDetailSale(null)} />}
    {profileModalOpen && <ProfileModal profile={auth.user} onClose={() => setProfileModalOpen(false)} onUpdated={(user) => setAuth((current) => current ? { ...current, user } : current)} />}
  </main>;
}

function ProfileModal({ profile, onClose, onUpdated }: { profile: UserProfile; onClose: () => void; onUpdated: (profile: UserProfile) => void }) {
  const [name, setName] = useState(profile.name);
  const [birthDate, setBirthDate] = useState(profile.birthDate?.slice(0, 10) ?? '');
  const [profileImage, setProfileImage] = useState<string | null>(profile.profileImage);
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  async function selectImage(file?: File) {
    if (!file) return;
    setProfileError(''); setProfileMessage('');
    try { setProfileImage(await prepareProfileImage(file)); }
    catch (reason) { setProfileError(reason instanceof Error ? reason.message : 'Não foi possível processar a foto.'); }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSavingProfile(true); setProfileError(''); setProfileMessage('');
    try {
      const updated = await api<UserProfile>('/auth/profile', { method: 'PATCH', body: JSON.stringify({ name, birthDate: birthDate || null, profileImage }) });
      onUpdated(updated); setProfileMessage('Perfil atualizado com sucesso.');
    } catch (reason) { setProfileError(reason instanceof Error ? reason.message : 'Não foi possível atualizar o perfil.'); }
    finally { setSavingProfile(false); }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSavingPassword(true); setPasswordError(''); setPasswordMessage('');
    const form = event.currentTarget; const data = new FormData(form);
    try {
      const result = await api<{ message: string }>('/auth/password', { method: 'PATCH', body: JSON.stringify({ currentPassword: data.get('currentPassword'), newPassword: data.get('newPassword'), confirmPassword: data.get('confirmPassword') }) });
      form.reset(); setPasswordMessage(result.message);
    } catch (reason) { setPasswordError(reason instanceof Error ? reason.message : 'Não foi possível alterar a senha.'); }
    finally { setSavingPassword(false); }
  }

  return <div className="modal-backdrop"><section className="modal profile-modal" role="dialog" aria-modal="true" aria-labelledby="profile-title"><div className="modal-head"><div><p className="kicker">Minha conta</p><h2 id="profile-title">Editar perfil</h2></div><button type="button" onClick={onClose} aria-label="Fechar">×</button></div><form className="profile-section" onSubmit={saveProfile}><div className="profile-section-title"><div><h3>Dados pessoais</h3><p>Atualize como você aparece no ERP.</p></div></div><div className="profile-photo-row"><span className="profile-photo-preview">{profileImage ? <img src={profileImage} alt="Prévia da foto de perfil" /> : profileInitials(name)}</span><div><label className="photo-upload">Escolher foto<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void selectImage(event.target.files?.[0])} /></label><button className="link-button" type="button" onClick={() => setProfileImage(null)} disabled={!profileImage}>Remover foto</button><small>JPEG, PNG ou WebP. A imagem será reduzida automaticamente.</small></div></div><div className="form-grid"><label>Nome completo<input value={name} onChange={(event) => setName(event.target.value)} maxLength={160} autoComplete="name" required /></label><label>Data de nascimento<input type="date" value={birthDate} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setBirthDate(event.target.value)} autoComplete="bday" /></label></div><label>E-mail<input value={profile.email} disabled /></label>{profileError && <div className="alert error" role="alert">{profileError}</div>}{profileMessage && <div className="alert success" role="status">{profileMessage}</div>}<div className="profile-actions"><button className="primary" disabled={savingProfile}>{savingProfile ? 'Salvando…' : 'Salvar dados pessoais'}</button></div></form><form className="profile-section" onSubmit={savePassword}><div className="profile-section-title"><div><h3>Trocar senha</h3><p>Ao alterar, as outras sessões abertas serão encerradas.</p></div><span className="security-mark">✓ Seguro</span></div><label>Senha atual<input name="currentPassword" type="password" autoComplete="current-password" minLength={8} required /></label><div className="form-grid"><label>Nova senha<input name="newPassword" type="password" autoComplete="new-password" minLength={10} required /></label><label>Confirmar nova senha<input name="confirmPassword" type="password" autoComplete="new-password" minLength={10} required /></label></div><p className="password-hint">Use pelo menos 10 caracteres, com maiúscula, minúscula, número e símbolo.</p>{passwordError && <div className="alert error" role="alert">{passwordError}</div>}{passwordMessage && <div className="alert success" role="status">{passwordMessage}</div>}<div className="profile-actions"><button className="primary" disabled={savingPassword}>{savingPassword ? 'Alterando…' : 'Alterar senha'}</button></div></form><div className="modal-actions"><button className="secondary" type="button" onClick={onClose}>Fechar</button></div></section></div>;
}

function Overview({ dashboard, month, organization, profileName, onMonthChange, onNavigate, onNewSale }: { dashboard: Dashboard | null; month: string; organization: Organization | null; profileName: string; onMonthChange: (month: string) => void; onNavigate: (section: Section) => void; onNewSale: () => void }) {
  const revenue = Number(dashboard?.sales._sum.total ?? 0);
  const receivables = Number(dashboard?.receivables._sum.amount ?? 0);
  const firstName = profileName.trim().split(/\s+/)[0] || 'Usuário';
  const periodLabel = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(new Date(`${month}-15T12:00:00-03:00`));
  return <><div className="page-heading"><div><p className="kicker">Visão geral</p><h1>Olá, {firstName}</h1><p>Acompanhe o pulso da operação de {organization?.tradeName ?? 'sua empresa'}.</p></div><button className="primary" onClick={onNewSale}>+ Nova venda</button></div>
    <article className="panel overview-period"><div><span className="export-icon">◫</span><div><h2>Período de análise</h2><p>Resultados de <strong>{periodLabel}</strong>.</p></div></div><label>Mês e ano<input aria-label="Mês e ano da análise" type="month" value={month} onChange={(event) => onMonthChange(event.target.value)} /></label></article>
    {(dashboard?.lowStock ?? 0) > 0 && <button className="stock-alert" onClick={() => onNavigate('stock')}><span>!</span><div><strong>Atenção ao estoque</strong><small>{dashboard?.lowStock} {dashboard?.lowStock === 1 ? 'item atingiu' : 'itens atingiram'} o estoque mínimo configurado.</small></div><i>Ver estoque ›</i></button>}
    <div className="payable-alert-grid">
      <button className="stock-alert payable-alert upcoming" onClick={() => onNavigate('payables')}><span>⌛</span><div><strong>Próximas do vencimento</strong><small>{dashboard?.payables.dueSoon ?? 0} {(dashboard?.payables.dueSoon ?? 0) === 1 ? 'conta vence' : 'contas vencem'} nos próximos {dashboard?.payables.dueSoonDays ?? 7} dias.</small></div><i>Ver contas ›</i></button>
      <button className="stock-alert payable-alert overdue" onClick={() => onNavigate('payables')}><span>!</span><div><strong>Contas vencidas</strong><small>{dashboard?.payables.overdue ?? 0} {(dashboard?.payables.overdue ?? 0) === 1 ? 'conta está vencida' : 'contas estão vencidas'}.</small></div><i>Ver contas ›</i></button>
    </div>
    <div className="metric-grid"><Metric label="Faturamento no período" value={money(revenue)} note={`${dashboard?.sales._count ?? 0} ${dashboard?.sales._count === 1 ? 'venda concluída' : 'vendas concluídas'}`} tone="green" /><Metric label="Contas a receber no período" value={money(receivables)} note="Títulos com vencimento no mês" tone="gold" /><Metric label="Estoque em risco" value={String(dashboard?.lowStock ?? 0)} note="Itens com alerta ativo no mínimo configurado" tone="red" /><Metric label="Projetos ativos" value={String(dashboard?.activeProjects ?? 0)} note="Em execução no período" tone="blue" /></div>
    <div className="overview-grid"><article className="panel"><div className="panel-title"><div><h2>Acesso rápido</h2><p>Operações mais usadas no dia a dia.</p></div></div><div className="quick-grid"><Quick icon="◈" label="Vendas" detail="Pedidos e pagamentos" onClick={() => onNavigate('sales')} /><Quick icon="▦" label="Estoque" detail="Saldos e lotes" onClick={() => onNavigate('stock')} /><Quick icon="✦" label="Serviços" detail="Agenda e execução" onClick={() => onNavigate('services')} /><Quick icon="↗" label="Contas a receber" detail="Recebimentos e vencimentos" onClick={() => onNavigate('finance')} /></div></article><article className="panel attention"><div className="panel-title"><div><h2>Ambiente seguro</h2><p>Controles operacionais ativos.</p></div><span className="status-dot">Ativo</span></div><ul><li><span>✓</span>Sessões revogáveis e cookies protegidos</li><li><span>✓</span>Permissões por empresa</li><li><span>✓</span>Auditoria de ações sensíveis</li><li><span>!</span>Fiscal real bloqueado até homologação</li></ul></article></div></>;
}

function Metric({ label, value, note, tone }: { label: string; value: string; note: string; tone: string }) { return <article className={`metric ${tone}`}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>; }
function Quick({ icon, label, detail, onClick }: { icon: string; label: string; detail: string; onClick: () => void }) { return <button className="quick" onClick={onClick}><span>{icon}</span><div><b>{label}</b><small>{detail}</small></div><i>›</i></button>; }

function editProtection(section: Section, row: Row) {
  const status = typeof row.status === 'string' ? row.status : '';
  if (section === 'quotes' && (status === 'CONVERTED' || status === 'CANCELLED')) return 'Orçamentos convertidos ou cancelados são imutáveis';
  if (section === 'services' && (status === 'COMPLETED' || status === 'CANCELLED')) return 'Ordens concluídas ou canceladas são imutáveis';
  return '';
}

function DataSection({ section, config, rows, loading, error, onNew, onEditStock, onEdit, onDelete }: { section: Section; config: NonNullable<(typeof sectionConfig)[Section]>; rows: Row[]; loading: boolean; error: string; onNew: (() => void) | undefined; onEditStock: (row: Row) => void; onEdit: (row: Row) => void; onDelete: ((ids: string[]) => Promise<number>) | undefined }) {
  const exportConfig = sectionExports[section];
  const today = new Date();
  const [periodFrom, setPeriodFrom] = useState(new Date(today.getFullYear(), today.getMonth(), 1).toLocaleDateString('en-CA'));
  const [periodTo, setPeriodTo] = useState(new Date(today.getFullYear(), today.getMonth() + 1, 0).toLocaleDateString('en-CA'));
  const filteredRows = useMemo(() => section !== 'payables' ? rows : rows.filter((row) => {
    const dueDate = typeof row.dueDate === 'string' ? new Date(row.dueDate) : null;
    if (!dueDate || Number.isNaN(dueDate.valueOf())) return false;
    return dueDate >= new Date(`${periodFrom}T00:00:00`) && dueDate <= new Date(`${periodTo}T23:59:59.999`);
  }), [periodFrom, periodTo, rows, section]);
  const columns = section === 'stock' ? [...config.columns, { key: 'available', label: 'Disponível' }, { key: 'minimumStock', label: 'Estoque mínimo' }, { key: 'notification', label: 'Notificação' }, { key: 'alert', label: 'Alerta' }, { key: 'actions', label: 'Ações' }] : section === 'audit' ? config.columns : [...config.columns, { key: 'actions', label: 'Ações' }];
  const selectableIds = useMemo(() => filteredRows.flatMap((row) => typeof row.id === 'string' ? [row.id] : []), [filteredRows]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  useEffect(() => { setSelected(new Set()); setConfirming(false); }, [section, filteredRows]);
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));
  const toggle = (id: string) => setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(selectableIds));
  return <><div className="page-heading"><div><p className="kicker">Operação</p><h1>{config.title}</h1><p>{config.description}</p></div>{onNew && <button className="primary" onClick={onNew}>+ Novo cadastro</button>}</div>{exportConfig && <PeriodCsvExport {...exportConfig} />}{section === 'payables' && <article className="panel payable-period"><div className="export-copy"><span className="export-icon">◫</span><div><h2>Filtrar por vencimento</h2><p>Selecione o período das contas que deseja visualizar.</p></div></div><div className="period-fields"><label>Data inicial<input aria-label="Data inicial do vencimento" type="date" value={periodFrom} max={periodTo} onInput={(event) => setPeriodFrom(event.currentTarget.value)} /></label><label>Data final<input aria-label="Data final do vencimento" type="date" value={periodTo} min={periodFrom} onInput={(event) => setPeriodTo(event.currentTarget.value)} /></label></div><small>O período é aplicado à data de vencimento dos registros.</small></article>}{error && <div className="alert error">{error}</div>}<article className="panel table-panel"><div className="table-tools"><label className="search">⌕<input placeholder={`Buscar em ${config.title.toLowerCase()}…`} /></label><div className="table-tools-actions">{onDelete && selected.size > 0 && <button type="button" className="danger-button" onClick={() => setConfirming(true)}>Excluir selecionados ({selected.size})</button>}<span>{filteredRows.length} registros</span></div></div><div className="table-wrap"><table><thead><tr>{onDelete && <th className="selection-cell"><input className="row-checkbox" type="checkbox" checked={allSelected} onChange={toggleAll} aria-label={`Selecionar todos os registros de ${config.title}`} /></th>}{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead><tbody>{loading ? <tr><td colSpan={columns.length + (onDelete ? 1 : 0)} className="empty">Carregando…</td></tr> : filteredRows.length === 0 ? <tr><td colSpan={columns.length + (onDelete ? 1 : 0)} className="empty">Nenhum registro encontrado no período.</td></tr> : filteredRows.map((row, index) => { const id = typeof row.id === 'string' ? row.id : ''; const available = Number(row.physical ?? 0) - Number(row.reserved ?? 0); const minimum = Number(row.minimumStock ?? 0); const alertEnabled = row.lowStockAlertEnabled === true; const low = alertEnabled && available <= minimum; const protection = editProtection(section, row); return <tr className={section === 'stock' && low ? 'low-stock-row' : ''} key={id || index}>{onDelete && <td className="selection-cell"><input className="row-checkbox" type="checkbox" checked={selected.has(id)} onChange={() => toggle(id)} aria-label={`Selecionar registro ${index + 1} de ${config.title}`} /></td>}{columns.map((column) => <td key={column.key}>{column.key === 'available' ? available.toLocaleString('pt-BR') : column.key === 'minimumStock' ? minimum.toLocaleString('pt-BR') : column.key === 'notification' ? <span className={alertEnabled ? 'stock-ok' : 'stock-disabled'}>{alertEnabled ? 'Ativada' : 'Desativada'}</span> : column.key === 'alert' ? (low ? <span className="stock-warning">! Estoque baixo</span> : <span className="stock-ok">Normal</span>) : column.key === 'actions' ? <button className="table-action edit" type="button" onClick={() => section === 'stock' ? onEditStock(row) : onEdit(row)} disabled={Boolean(protection)} title={protection || `Editar item de ${config.title}`}>Editar item</button> : column.key === 'status' ? <span className="badge">{display(readPath(row, column.key), column.key)}</span> : display(readPath(row, column.key), column.key)}</td>)}</tr>; })}</tbody></table></div>{section === 'cash' && <p className="table-note">Aberturas e fechamentos adicionais também estão disponíveis pela API documentada.</p>}{section === 'audit' && <p className="table-note">A trilha de auditoria é imutável e não permite edição ou exclusão.</p>}</article>{confirming && onDelete && <DeleteConfirmation count={selected.size} label={config.title.toLowerCase()} onClose={() => setConfirming(false)} onConfirm={() => onDelete([...selected])} />}</>;
}

function saleStatus(status: string) {
  if (status === 'DRAFT') return { label: 'Orçamento', tone: 'quote' };
  if (status === 'CANCELLED' || status === 'RETURNED') return { label: status === 'RETURNED' ? 'Devolvido' : 'Cancelado', tone: 'cancelled' };
  if (status === 'PAID' || status === 'COMPLETED') return { label: 'Aprovado', tone: 'approved' };
  return { label: 'Aguardando', tone: 'pending' };
}

function SalesSection({ rows, loading, error, onNew, onDetails, onEdit, onReplicate, onDelete }: { rows: SaleRecord[]; loading: boolean; error: string; onNew: () => void; onDetails: (sale: SaleRecord) => void; onEdit: (sale: SaleRecord) => void; onReplicate: (sale: SaleRecord) => void; onDelete: (ids: string[]) => Promise<number> }) {
  const sales = rows.filter((sale) => Array.isArray(sale.items));
  const [selected, setSelected] = useState<Set<string>>(new Set()); const [confirming, setConfirming] = useState(false);
  useEffect(() => { setSelected(new Set()); setConfirming(false); }, [rows]);
  const allSelected = sales.length > 0 && sales.every((sale) => selected.has(sale.id));
  const toggle = (id: string) => setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  return <><div className="page-heading"><div><p className="kicker">Operação</p><h1>Vendas e PDV</h1><p>Consulte, edite orçamentos e acompanhe a situação dos pedidos.</p></div><button className="primary" onClick={onNew}>+ Nova venda</button></div><PeriodCsvExport title="Exportar vendas por período" description="Escolha as datas para baixar os pedidos em formato CSV." endpoint="/reports/sales.csv" prefix="vendas" details="O arquivo inclui número, situação, valor total, data do pedido e data da entrega." />{error && <div className="alert error">{error}</div>}<article className="panel table-panel"><div className="table-tools"><label className="search">⌕<input placeholder="Buscar em vendas e PDV…" /></label><div className="table-tools-actions">{selected.size > 0 && <button type="button" className="danger-button" onClick={() => setConfirming(true)}>Excluir selecionados ({selected.size})</button>}<span>{sales.length} registros</span></div></div><div className="table-wrap"><table className="sales-table"><thead><tr><th className="selection-cell"><input className="row-checkbox" type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(sales.map(({ id }) => id)))} aria-label="Selecionar todas as vendas" /></th><th>Número</th><th>Total</th><th>Data do pedido</th><th>Data da entrega</th><th>Status e ações</th></tr></thead><tbody>{loading ? <tr><td colSpan={6} className="empty">Carregando…</td></tr> : sales.length === 0 ? <tr><td colSpan={6} className="empty">Nenhum pedido encontrado.</td></tr> : sales.map((sale) => { const status = saleStatus(sale.status); return <tr key={sale.id}><td className="selection-cell"><input className="row-checkbox" type="checkbox" checked={selected.has(sale.id)} onChange={() => toggle(sale.id)} aria-label={`Selecionar venda ${sale.number}`} /></td><td><strong>{sale.number}</strong><small>{sale.items.length} {sale.items.length === 1 ? 'item' : 'itens'}</small></td><td>{money(Number(sale.total))}</td><td>{display(sale.createdAt, 'createdAt')}</td><td>{sale.deliveryDate ? new Intl.DateTimeFormat('pt-BR').format(new Date(sale.deliveryDate)) : 'Não informada'}</td><td><div className="row-actions"><button className={`status-action ${status.tone}`} type="button" disabled>{status.label}</button><button className="table-action" type="button" onClick={() => onDetails(sale)}>Detalhes</button><button className="table-action edit" type="button" onClick={() => onEdit(sale)} disabled={sale.status !== 'DRAFT'} title={sale.status === 'DRAFT' ? 'Editar orçamento' : 'Pedidos aprovados ou cancelados são imutáveis'}>Editar</button><button className="table-action" type="button" onClick={() => onReplicate(sale)} title="Criar um novo orçamento com os mesmos dados">Replicar pedido</button></div></td></tr>; })}</tbody></table></div></article>{confirming && <DeleteConfirmation count={selected.size} label="vendas" onClose={() => setConfirming(false)} onConfirm={() => onDelete([...selected])} />}</>;
}

function DeleteConfirmation({ count, label, onClose, onConfirm }: { count: number; label: string; onClose: () => void; onConfirm: () => Promise<number> }) {
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  async function confirm() { setBusy(true); setMessage(''); try { await onConfirm(); onClose(); } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Não foi possível excluir os registros.'); } finally { setBusy(false); } }
  return <div className="modal-backdrop" onMouseDown={onClose}><article className="modal confirm-delete" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" onMouseDown={(event) => event.stopPropagation()}><div className="modal-head"><div><p className="kicker">Confirmar exclusão</p><h2 id="delete-title">Excluir {count} {count === 1 ? 'registro' : 'registros'}?</h2></div><button type="button" onClick={onClose} aria-label="Fechar">×</button></div><p>Os itens selecionados em {label} deixarão de aparecer nas telas operacionais. O histórico técnico e a auditoria serão preservados.</p>{message && <div className="alert error" role="alert">{message}</div>}<div className="modal-actions"><button type="button" className="secondary" onClick={onClose} disabled={busy}>Cancelar</button><button type="button" className="danger-button solid" onClick={confirm} disabled={busy}>{busy ? 'Excluindo…' : 'Excluir selecionados'}</button></div></article></div>;
}

function PeriodCsvExport({ title, description, endpoint, prefix, details }: { title: string; description: string; endpoint: string; prefix: string; details: string }) {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  async function downloadCsv() {
    setMessage(null);
    if (!from || !to || from > to) { setMessage({ tone: 'error', text: 'Selecione um período válido.' }); return; }
    setExporting(true);
    try {
      const start = new Date(`${from}T00:00:00`).toISOString();
      const end = new Date(`${to}T23:59:59.999`).toISOString();
      const response = await fetch(`${API}${endpoint}?from=${encodeURIComponent(start)}&to=${encodeURIComponent(end)}`, { credentials: 'include' });
      if (!response.ok) throw new Error(`Não foi possível gerar o CSV (HTTP ${response.status}).`);
      const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement('a');
      link.href = url; link.download = `${prefix}-${from}-a-${to}.csv`; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
      setMessage({ tone: 'success', text: `Arquivo de ${new Intl.DateTimeFormat('pt-BR').format(new Date(`${from}T12:00:00`))} a ${new Intl.DateTimeFormat('pt-BR').format(new Date(`${to}T12:00:00`))} baixado.` });
    } catch (reason) { setMessage({ tone: 'error', text: reason instanceof Error ? reason.message : 'Erro ao baixar o arquivo.' }); }
    finally { setExporting(false); }
  }

  return <article className="panel finance-export"><div className="export-copy"><span className="export-icon">⇩</span><div><h2>{title}</h2><p>{description}</p></div></div><div className="period-fields"><label>Data inicial<input aria-label={`${title}: data inicial`} type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} /></label><label>Data final<input aria-label={`${title}: data final`} type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} /></label><button type="button" className="primary" onClick={downloadCsv} disabled={exporting}>{exporting ? 'Gerando…' : '⇩ Baixar CSV'}</button></div>{message && <div className={`alert ${message.tone}`} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</div>}<small>{details}</small></article>;
}

function FinanceSection({ config, rows, loading, error, onDelete, onEdit }: { config: NonNullable<(typeof sectionConfig)['finance']>; rows: Row[]; loading: boolean; error: string; onDelete: (ids: string[]) => Promise<number>; onEdit: (row: Row) => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [exportSuccess, setExportSuccess] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const selectableIds = useMemo(() => rows.flatMap((row) => typeof row.id === 'string' ? [row.id] : []), [rows]);
  useEffect(() => { setSelected(new Set()); setConfirming(false); }, [rows]);
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));
  const toggle = (id: string) => setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  async function downloadCsv() {
    setExportError(''); setExportSuccess('');
    if (!from || !to || from > to) { setExportError('Selecione um período válido.'); return; }
    setExporting(true);
    try {
      const start = new Date(`${from}T00:00:00`).toISOString();
      const end = new Date(`${to}T23:59:59.999`).toISOString();
      const response = await fetch(`${API}/reports/financial.csv?from=${encodeURIComponent(start)}&to=${encodeURIComponent(end)}`, { credentials: 'include' });
      if (!response.ok) throw new Error(`Não foi possível gerar o CSV (HTTP ${response.status}).`);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = `contas-a-receber-${from}-a-${to}.csv`; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
      setExportSuccess(`Arquivo de entradas de ${new Intl.DateTimeFormat('pt-BR').format(new Date(`${from}T12:00:00`))} a ${new Intl.DateTimeFormat('pt-BR').format(new Date(`${to}T12:00:00`))} baixado.`);
    } catch (reason) { setExportError(reason instanceof Error ? reason.message : 'Erro ao baixar o arquivo.'); }
    finally { setExporting(false); }
  }

  return <><div className="page-heading"><div><p className="kicker">Operação</p><h1>{config.title}</h1><p>{config.description}</p></div></div><article className="panel finance-export"><div className="export-copy"><span className="export-icon">⇩</span><div><h2>Exportar entradas da empresa</h2><p>Escolha o período para baixar somente as entradas em formato CSV.</p></div></div><div className="period-fields"><label>Data inicial<input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} /></label><label>Data final<input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} /></label><button type="button" className="primary" onClick={downloadCsv} disabled={exporting}>{exporting ? 'Gerando…' : '⇩ Baixar CSV'}</button></div>{exportError && <div className="alert error" role="alert">{exportError}</div>}{exportSuccess && <div className="alert success" role="status">{exportSuccess}</div>}<small>O arquivo inclui apenas movimentações de entrada, com data, conta, descrição, valor e origem.</small></article>{error && <div className="alert error">{error}</div>}<article className="panel table-panel finance-table"><div className="table-tools"><label className="search">⌕<input placeholder="Buscar em contas a receber…" /></label><div className="table-tools-actions">{selected.size > 0 && <button type="button" className="danger-button" onClick={() => setConfirming(true)}>Excluir selecionados ({selected.size})</button>}<span>{rows.length} registros</span></div></div><div className="table-wrap"><table><thead><tr><th className="selection-cell"><input className="row-checkbox" type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(selectableIds))} aria-label="Selecionar todas as contas a receber" /></th>{config.columns.map((column) => <th key={column.key}>{column.label}</th>)}<th>Ações</th></tr></thead><tbody>{loading ? <tr><td colSpan={config.columns.length + 2} className="empty">Carregando…</td></tr> : rows.length === 0 ? <tr><td colSpan={config.columns.length + 2} className="empty">Nenhum registro encontrado.</td></tr> : rows.map((row, index) => { const id = typeof row.id === 'string' ? row.id : ''; return <tr key={id || index}><td className="selection-cell"><input className="row-checkbox" type="checkbox" checked={selected.has(id)} onChange={() => toggle(id)} aria-label={`Selecionar conta a receber ${index + 1}`} /></td>{config.columns.map((column) => <td key={column.key}>{column.key === 'status' ? <span className="badge">{display(readPath(row, column.key), column.key)}</span> : display(readPath(row, column.key), column.key)}</td>)}<td><button className="table-action edit" type="button" onClick={() => onEdit(row)} title="Editar conta a receber">Editar item</button></td></tr>; })}</tbody></table></div></article>{confirming && <DeleteConfirmation count={selected.size} label="contas a receber" onClose={() => setConfirming(false)} onConfirm={() => onDelete([...selected])} />}</>;
}

function NewSaleSection({ auth, organization, initialSale, replicate = false, onCancel, onCreated }: { auth: Auth; organization: Organization | null; initialSale?: SaleRecord; replicate?: boolean; onCancel: () => void; onCreated: () => Promise<void> }) {
  const [stock, setStock] = useState<StockOption[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [registers, setRegisters] = useState<CashRegisterOption[]>([]);
  const [branchId, setBranchId] = useState(initialSale?.branchId ?? auth.branchId ?? organization?.branches[0]?.id ?? '');
  const [warehouseId, setWarehouseId] = useState(initialSale?.warehouseId ?? '');
  const [customerId, setCustomerId] = useState(initialSale?.customerId ?? '');
  const [cashSessionId, setCashSessionId] = useState(initialSale?.cashSessionId ?? '');
  const [number, setNumber] = useState(initialSale?.number ?? '');
  const [deliveryDate, setDeliveryDate] = useState(initialSale?.deliveryDate?.slice(0, 10) ?? '');
  const [discount, setDiscount] = useState(initialSale?.discount ?? '0.00');
  const [paymentMethod, setPaymentMethod] = useState(initialSale?.payments[0]?.method ?? 'PIX');
  const [installments, setInstallments] = useState(String(initialSale?.payments[0]?.installments ?? 1));
  const [orderStatus, setOrderStatus] = useState<'DRAFT' | 'PAID'>(replicate ? 'DRAFT' : initialSale?.status === 'DRAFT' ? 'DRAFT' : 'PAID');
  const [items, setItems] = useState<SaleFormItem[]>(initialSale?.items.map(({ productId, quantity, unitPrice, unitCost }) => ({ productId, quantity, unitPrice, unitCost })) ?? [{ productId: '', quantity: '1', unitPrice: '0.00', unitCost: '0.0000' }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!initialSale || replicate) setNumber(`VEN-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}`);
    void Promise.all([
      api<StockOption[]>('/inventory/stock'),
      api<CustomerOption[]>('/catalog/customers'),
      api<CashRegisterOption[]>('/operations/cash/registers').catch(() => []),
    ]).then(([stockRows, customerRows, cashRows]) => { setStock(stockRows); setCustomers(customerRows); setRegisters(cashRows); }).catch((reason: Error) => setError(reason.message));
  }, [initialSale, replicate]);

  const warehouses = useMemo(() => Array.from(new Map(stock.filter((item) => !branchId || item.warehouse.branchId === branchId).map((item) => [item.warehouse.id, item.warehouse])).values()), [branchId, stock]);
  useEffect(() => { if (!warehouses.some((warehouse) => warehouse.id === warehouseId)) setWarehouseId(warehouses[0]?.id ?? ''); }, [warehouseId, warehouses]);
  const availableStock = useMemo(() => stock.filter((item) => item.warehouse.id === warehouseId && Number(item.physical) - Number(item.reserved) > 0), [stock, warehouseId]);
  const openSessions = registers.filter((register) => register.branchId === branchId).flatMap((register) => register.sessions.filter((session) => !session.closedAt).map((session) => ({ ...session, registerName: register.name })));
  const subtotal = items.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.unitPrice || 0), 0);
  const total = Math.max(0, subtotal - Number(discount || 0));

  function updateItem(index: number, patch: Partial<SaleFormItem>) { setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item)); }
  function selectProduct(index: number, productId: string) {
    const selected = availableStock.find((item) => item.product.id === productId);
    updateItem(index, { productId, unitPrice: Number(selected?.product.salePrice ?? 0).toFixed(2), unitCost: Number(selected?.product.averageCost ?? 0).toFixed(4) });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('');
    if (!branchId || !warehouseId || items.some((item) => !item.productId) || total <= 0) { setError('Preencha filial, depósito e ao menos um item válido.'); return; }
    setBusy(true);
    try {
      const editing = Boolean(initialSale && !replicate);
      await api(editing ? `/operations/sales/${initialSale!.id}` : '/operations/sales', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify({
        branchId, warehouseId, number, status: orderStatus, ...(customerId && { customerId }), ...(cashSessionId && { cashSessionId }), ...(deliveryDate && { deliveryDate: new Date(`${deliveryDate}T12:00:00-03:00`).toISOString() }), discount: Number(discount || 0).toFixed(2),
        items: items.map((item) => ({ ...item, quantity: Number(item.quantity).toFixed(3), unitPrice: Number(item.unitPrice).toFixed(2), unitCost: Number(item.unitCost).toFixed(4) })),
        payments: [{ method: paymentMethod, amount: total.toFixed(2), installments: Number(installments) }],
      }) });
      await onCreated();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível criar a venda.'); }
    finally { setBusy(false); }
  }

  return <form className="sale-page" onSubmit={submit}>
    <div className="page-heading sale-heading"><div><p className="kicker">Vendas e PDV</p><h1>{replicate ? 'Replicar pedido' : initialSale ? 'Editar orçamento' : 'Novo pedido'}</h1><p>{replicate ? 'Revise a cópia antes de salvar o novo orçamento.' : initialSale ? 'Atualize o orçamento ou aprove o pedido para baixar o estoque.' : 'Registre os itens, o cliente e a forma de pagamento.'}</p></div><span className="order-number">{number || 'Gerando número…'}</span></div>
    {error && <div className="alert error" role="alert">{error}</div>}
    <div className="sale-layout"><div className="sale-main">
      <article className="panel sale-card"><div className="panel-title"><div><h2>Dados do pedido</h2><p>Origem da venda, cliente e previsão de entrega.</p></div><span className="step-number">1</span></div><div className="form-grid three"><label>Número do pedido<input value={number} onChange={(event) => setNumber(event.target.value)} required maxLength={64} /></label><label>Filial<select value={branchId} onChange={(event) => setBranchId(event.target.value)} required>{organization?.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label><label>Depósito<select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)} required><option value="">Selecione</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></label></div><div className="form-grid"><label>Cliente (opcional)<select value={customerId} onChange={(event) => setCustomerId(event.target.value)}><option value="">Consumidor não identificado</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}{customer.document ? ` • ${customer.document}` : ''}</option>)}</select></label><label>Data da entrega<input type="date" value={deliveryDate} onChange={(event) => setDeliveryDate(event.target.value)} /></label></div></article>
      <article className="panel sale-card"><div className="panel-title"><div><h2>Itens do pedido</h2><p>Produtos disponíveis no depósito selecionado.</p></div><span className="step-number">2</span></div><div className="sale-items">{items.map((item, index) => <div className="sale-item" key={index}><label className="product-field">Produto<select value={item.productId} onChange={(event) => selectProduct(index, event.target.value)} required><option value="">Selecione um produto</option>{availableStock.map((stockItem) => <option key={stockItem.product.id} value={stockItem.product.id}>{stockItem.product.sku} — {stockItem.product.name} ({Number(stockItem.physical) - Number(stockItem.reserved)} disp.)</option>)}</select></label><label>Quantidade<input type="number" min="0.001" step="0.001" value={item.quantity} onChange={(event) => updateItem(index, { quantity: event.target.value })} required /></label><label>Preço unitário<input type="number" min="0" step="0.01" value={item.unitPrice} onChange={(event) => updateItem(index, { unitPrice: event.target.value })} required /></label><strong>{money(Number(item.quantity || 0) * Number(item.unitPrice || 0))}</strong>{items.length > 1 && <button type="button" className="remove-item" onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))} title="Remover item">×</button>}</div>)}</div><button type="button" className="add-item" onClick={() => setItems((current) => [...current, { productId: '', quantity: '1', unitPrice: '0.00', unitCost: '0.0000' }])}>+ Adicionar outro item</button></article>
      <article className="panel sale-card"><div className="panel-title"><div><h2>Situação e pagamento</h2><p>Salve como orçamento ou aprove o pedido.</p></div><span className="step-number">3</span></div><div className="form-grid three"><label>Situação<select value={orderStatus} onChange={(event) => setOrderStatus(event.target.value as 'DRAFT' | 'PAID')}><option value="DRAFT">Orçamento</option><option value="PAID">Aprovado</option></select></label><label>Forma de pagamento<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)} disabled={orderStatus === 'DRAFT'}><option value="PIX">PIX</option><option value="DINHEIRO">Dinheiro</option><option value="CARTAO_CREDITO">Cartão de crédito</option><option value="CARTAO_DEBITO">Cartão de débito</option><option value="BOLETO">Boleto</option></select></label><label>Parcelas<input type="number" min="1" max="48" value={installments} onChange={(event) => setInstallments(event.target.value)} disabled={orderStatus === 'DRAFT'} /></label></div><label>Sessão de caixa (opcional)<select value={cashSessionId} onChange={(event) => setCashSessionId(event.target.value)} disabled={orderStatus === 'DRAFT'}><option value="">Sem vínculo com caixa</option>{openSessions.map((session) => <option key={session.id} value={session.id}>{session.registerName}</option>)}</select></label></article>
    </div><aside className="panel order-summary"><p className="kicker">Resumo</p><h2>Seu pedido</h2><div><span>Subtotal</span><strong>{money(subtotal)}</strong></div><label>Desconto<input type="number" min="0" max={subtotal} step="0.01" value={discount} onChange={(event) => setDiscount(event.target.value)} /></label><div className="summary-total"><span>Total</span><strong>{money(total)}</strong></div><small>{items.length} {items.length === 1 ? 'item adicionado' : 'itens adicionados'}</small><button className="primary" disabled={busy || availableStock.length === 0}>{busy ? 'Salvando…' : orderStatus === 'DRAFT' ? 'Salvar orçamento' : 'Aprovar pedido'}</button><button type="button" className="secondary" onClick={onCancel}>Cancelar</button><p className="secure-note">{orderStatus === 'DRAFT' ? '○ O orçamento não movimenta o estoque.' : '✓ Estoque baixado por lote após a aprovação.'}</p></aside></div>
  </form>;
}

function TeamSection() {
  const [users, setUsers] = useState<Row[]>([]); const [roles, setRoles] = useState<Row[]>([]); const [error, setError] = useState('');
  useEffect(() => { void Promise.all([api<Row[]>('/administration/users'), api<Row[]>('/administration/roles')]).then(([u, r]) => { setUsers(u); setRoles(r); }).catch((reason: Error) => setError(reason.message)); }, []);
  return <><div className="page-heading"><div><p className="kicker">Configurações</p><h1>Equipe e perfis</h1><p>Usuários, filiais e permissões por empresa.</p></div></div>{error && <div className="alert error">{error}</div>}<div className="overview-grid"><article className="panel"><div className="panel-title"><h2>Usuários</h2><span>{users.length}</span></div><div className="stack-list">{users.map((user) => <div key={String(user.id)}><span className="initial">{String(user.name).slice(0, 2).toUpperCase()}</span><div><b>{String(user.name)}</b><small>{String(user.email)}</small></div><span className="badge">{String(user.status)}</span></div>)}</div></article><article className="panel"><div className="panel-title"><h2>Perfis de acesso</h2><span>{roles.length}</span></div><div className="stack-list">{roles.map((role) => <div key={String(role.id)}><span className="initial role">◆</span><div><b>{String(role.name)}</b><small>{Array.isArray(role.permissions) ? role.permissions.length : 0} permissões</small></div></div>)}</div></article></div></>;
}

function ReportsSection() { return <><div className="page-heading"><div><p className="kicker">Análises</p><h1>Relatórios</h1><p>Exporte dados e acompanhe os indicadores críticos.</p></div></div><PeriodCsvExport title="Vendas por período" description="Selecione as datas para gerar o relatório de vendas em CSV." endpoint="/reports/sales.csv" prefix="vendas" details="O arquivo inclui número, situação, valor total, data do pedido e data da entrega." /><div className="report-grid"><StockRiskReport /><Report title="Rentabilidade de projetos" detail="Custos previstos, realizados e receitas." href={`${API}/reports/project-profitability`} /></div></>; }
function Report({ title, detail, href }: { title: string; detail: string; href: string }) { return <article className="panel report"><span>▤</span><h2>{title}</h2><p>{detail}</p><a href={href} target="_blank">Abrir relatório ↗</a></article>; }

function StockRiskReport() {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<StockRiskItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function showReport() {
    setOpen(true); setLoading(true); setError('');
    try { setRows(await api<StockRiskItem[]>('/reports/stock-risk')); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível carregar o relatório.'); }
    finally { setLoading(false); }
  }

  const now = new Date();
  const expirationLimit = new Date(now.getTime() + 7 * 86_400_000);
  return <><article className="panel report"><span>▤</span><h2>Risco de estoque</h2><p>Itens no mínimo configurado ou com lotes próximos da validade.</p><button type="button" className="report-button" onClick={showReport}>Abrir relatório ↗</button></article>{open && <div className="modal-backdrop" onMouseDown={() => setOpen(false)}><article className="modal stock-risk-modal" role="dialog" aria-modal="true" aria-labelledby="stock-risk-title" onMouseDown={(event) => event.stopPropagation()}><div className="modal-head"><div><p className="kicker">Análise de estoque</p><h2 id="stock-risk-title">Risco de estoque</h2><p>Alertas de saldo mínimo e lotes vencidos ou que vencem nos próximos 7 dias.</p></div><button type="button" onClick={() => setOpen(false)} aria-label="Fechar relatório">×</button></div>{error && <div className="alert error" role="alert">{error}</div>}<div className="table-tools"><strong>{loading ? 'Carregando…' : `${rows.length} ${rows.length === 1 ? 'item em risco' : 'itens em risco'}`}</strong><button type="button" className="secondary" onClick={showReport} disabled={loading}>Atualizar</button></div><div className="table-wrap"><table><thead><tr><th>Produto</th><th>Disponível</th><th>Mínimo</th><th>Motivo do alerta</th><th>Lotes com validade crítica</th></tr></thead><tbody>{loading ? <tr><td colSpan={5} className="empty">Carregando relatório…</td></tr> : rows.length === 0 ? <tr><td colSpan={5} className="empty">Nenhum item apresenta risco de estoque.</td></tr> : rows.map((row) => { const available = Number(row.physical) - Number(row.reserved); const minimum = Number(row.minimumStock); const lowStock = row.lowStockAlertEnabled && available <= minimum; const criticalLots = row.lots.filter((lot) => Number(lot.quantity) > 0 && lot.expiresAt && new Date(lot.expiresAt) <= expirationLimit); return <tr key={row.id}><td><strong>{row.product.name}</strong><small>{row.product.sku}</small></td><td>{available.toLocaleString('pt-BR')}</td><td>{minimum.toLocaleString('pt-BR')}</td><td><div className="risk-reasons">{lowStock && <span className="stock-warning">! Estoque baixo</span>}{criticalLots.some((lot) => new Date(lot.expiresAt!) < now) && <span className="stock-warning">! Lote vencido</span>}{criticalLots.some((lot) => new Date(lot.expiresAt!) >= now) && <span className="stock-warning">⌛ Validade próxima</span>}</div></td><td>{criticalLots.length === 0 ? <span className="stock-ok">Nenhum</span> : <div className="critical-lots">{criticalLots.map((lot) => <span key={lot.id}><strong>{lot.code}</strong> · {Number(lot.quantity).toLocaleString('pt-BR')} un. · {new Intl.DateTimeFormat('pt-BR').format(new Date(lot.expiresAt!))}</span>)}</div>}</td></tr>; })}</tbody></table></div><div className="modal-actions"><button type="button" className="primary" onClick={() => setOpen(false)}>Fechar</button></div></article></div>}</>;
}

function SaleDetailsModal({ sale, onClose }: { sale: SaleRecord; onClose: () => void }) {
  const [products, setProducts] = useState<{ id: string; sku: string; name: string }[]>([]);
  useEffect(() => { void api<{ id: string; sku: string; name: string }[]>('/catalog/products').then(setProducts); }, []);
  const status = saleStatus(sale.status);
  return <div className="modal-backdrop" onMouseDown={onClose}><article className="modal sale-details" onMouseDown={(event) => event.stopPropagation()}><div className="modal-head"><div><p className="kicker">Detalhes do pedido</p><h2>{sale.number}</h2></div><button type="button" onClick={onClose}>×</button></div><div className="detail-metrics"><div><span>Situação</span><strong className={`detail-status ${status.tone}`}>{status.label}</strong></div><div><span>Data do pedido</span><strong>{display(sale.createdAt, 'createdAt')}</strong></div><div><span>Data da entrega</span><strong>{sale.deliveryDate ? new Intl.DateTimeFormat('pt-BR').format(new Date(sale.deliveryDate)) : 'Não informada'}</strong></div><div><span>Total</span><strong>{money(Number(sale.total))}</strong></div></div><div className="detail-block"><div className="panel-title"><h2>Itens</h2><span>{sale.items.length}</span></div><div className="detail-items">{sale.items.map((item) => { const product = products.find((candidate) => candidate.id === item.productId); return <div key={item.id}><div><b>{product?.name ?? 'Produto'}</b><small>{product?.sku ?? item.productId}</small></div><span>{Number(item.quantity)} × {money(Number(item.unitPrice))}</span><strong>{money(Number(item.total))}</strong></div>; })}</div></div><div className="detail-totals"><span>Subtotal <b>{money(Number(sale.subtotal))}</b></span><span>Desconto <b>{money(Number(sale.discount))}</b></span><span>Total <strong>{money(Number(sale.total))}</strong></span></div><div className="modal-actions"><button type="button" className="primary" onClick={onClose}>Fechar</button></div></article></div>;
}

function formValue(row: Row | null, key: string) { const value = row ? readPath(row, key) : undefined; return typeof value === 'string' || typeof value === 'number' ? String(value) : ''; }
function dateTimeInput(value: string) { if (!value) return ''; const date = new Date(value); if (Number.isNaN(date.valueOf())) return ''; return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); }

function EntityModal({ kind, organization, initialRow, onClose, onSubmit }: { kind: ModalKind; organization: Organization | null; initialRow: Row | null; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [productQuery, setProductQuery] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [selectionError, setSelectionError] = useState('');
  useEffect(() => {
    if (kind === 'quote' || kind === 'service') void api<CustomerOption[]>('/catalog/customers').then(setCustomers);
    if (kind === 'payable') void api<SupplierOption[]>('/catalog/suppliers').then(setSuppliers);
    if (kind === 'stock') void Promise.all([api<ProductOption[]>('/catalog/products'), api<WarehouseOption[]>('/inventory/warehouses')]).then(([productRows, warehouseRows]) => { setProducts(productRows.filter((product) => product.kind !== 'SERVICE')); setWarehouses(warehouseRows); });
  }, [kind]);
  const normalizedQuery = productQuery.trim().toLocaleLowerCase('pt-BR');
  const productSuggestions = products.filter((product) => !normalizedQuery || product.name.toLocaleLowerCase('pt-BR').includes(normalizedQuery) || product.sku.toLocaleLowerCase('pt-BR').includes(normalizedQuery)).slice(0, 8);
  const names: Record<ModalKind, string> = { customer: 'Cliente', supplier: 'Fornecedor', product: 'Produto', stock: 'Item no estoque', cash: 'Caixa', receivable: 'Conta a receber', payable: 'Conta a pagar', quote: 'Orçamento', service: 'Ordem de serviço' };
  const party = kind === 'customer' || kind === 'supplier';
  const address = initialRow?.address && typeof initialRow.address === 'object' ? formValue(initialRow.address as Row, 'logradouro') : '';
  const snapshot = initialRow ? readPath(initialRow, 'versions.0.snapshot') : null;
  const description = snapshot && typeof snapshot === 'object' ? formValue(snapshot as Row, 'descricao') : '';
  const editing = Boolean(initialRow);
  return <div className="modal-backdrop" onMouseDown={onClose}><form className="modal" onSubmit={(event) => { if (kind === 'stock' && !selectedProductId) { event.preventDefault(); setSelectionError('Selecione um produto na lista de sugestões.'); return; } onSubmit(event); }} onMouseDown={(event) => event.stopPropagation()}><div className="modal-head"><div><p className="kicker">{editing ? 'Editar cadastro' : 'Novo cadastro'}</p><h2>{names[kind]}</h2></div><button type="button" onClick={onClose}>×</button></div>
    {party && <><label>Tipo<select name="type" defaultValue={formValue(initialRow, 'type') || 'INDIVIDUAL'}><option value="INDIVIDUAL">Pessoa física</option><option value="COMPANY">Pessoa jurídica</option></select></label><label>Nome<input name="name" defaultValue={formValue(initialRow, 'name')} required maxLength={160} /></label><div className="form-grid"><label>CPF/CNPJ<input name="document" defaultValue={formValue(initialRow, 'document')} maxLength={18} /></label><label>Telefone<input name="phone" defaultValue={formValue(initialRow, 'phone')} maxLength={32} /></label></div><label>E-mail<input name="email" defaultValue={formValue(initialRow, 'email')} type="email" /></label></>}
    {kind === 'product' && <><div className="form-grid"><label>SKU<input name="sku" defaultValue={formValue(initialRow, 'sku')} required /></label><label>Tipo<select name="kind" defaultValue={formValue(initialRow, 'kind') || 'SIMPLE'}><option value="SIMPLE">Simples</option><option value="COMPOSITE">Composto</option><option value="SERVICE">Serviço</option></select></label></div><label>Nome<input name="name" defaultValue={formValue(initialRow, 'name')} required /></label><label>Preço de venda<input name="salePrice" defaultValue={formValue(initialRow, 'salePrice')} inputMode="decimal" placeholder="0.00" required /></label></>}
    {kind === 'cash' && <><label>Filial<select name="branchId" defaultValue={formValue(initialRow, 'branchId') || organization?.branches[0]?.id} required>{organization?.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label><div className="form-grid"><label>Código<input name="code" defaultValue={formValue(initialRow, 'code')} required maxLength={64} /></label><label>Nome<input name="name" defaultValue={formValue(initialRow, 'name')} required maxLength={160} /></label></div></>}
    {kind === 'receivable' && <><label>Descrição<input name="description" defaultValue={formValue(initialRow, 'description')} required maxLength={500} /></label><div className="form-grid"><label>Valor<input name="amount" type="number" min={formValue(initialRow, 'receivedAmount') || '0'} step="0.01" defaultValue={formValue(initialRow, 'amount')} required /></label><label>Vencimento<input name="dueDate" type="datetime-local" defaultValue={dateTimeInput(formValue(initialRow, 'dueDate'))} required /></label></div><p className="table-note">Valores já recebidos e movimentações financeiras permanecem imutáveis.</p></>}
    {kind === 'payable' && <><label>Fornecedor (opcional)<select key={suppliers.length} name="supplierId" defaultValue={formValue(initialRow, 'supplierId')}><option value="">Sem fornecedor vinculado</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label><label>Descrição<input name="description" defaultValue={formValue(initialRow, 'description')} required maxLength={500} /></label><div className="form-grid"><label>Valor<input name="amount" type="number" min={formValue(initialRow, 'paidAmount') || '0'} step="0.01" defaultValue={formValue(initialRow, 'amount')} required /></label><label>Vencimento<input name="dueDate" type="datetime-local" defaultValue={dateTimeInput(formValue(initialRow, 'dueDate'))} required /></label></div><p className="table-note">Valores já pagos e movimentações financeiras permanecem imutáveis.</p></>}
    {kind === 'stock' && <><label>Depósito<select name="warehouseId" required><option value="">Selecione o depósito</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></label><label className="autocomplete-field">Produto<input type="text" value={productQuery} onFocus={() => setSuggestionsOpen(true)} onChange={(event) => { setProductQuery(event.target.value); setSelectedProductId(''); setSelectionError(''); setSuggestionsOpen(true); }} placeholder="Digite o nome ou SKU do produto" role="combobox" aria-expanded={suggestionsOpen} aria-controls="product-suggestions" aria-autocomplete="list" autoComplete="off" required />{suggestionsOpen && <div className="autocomplete-menu" id="product-suggestions" role="listbox">{productSuggestions.length === 0 ? <span>Nenhum produto semelhante encontrado.</span> : productSuggestions.map((product) => <button key={product.id} type="button" role="option" aria-selected={selectedProductId === product.id} onClick={() => { setSelectedProductId(product.id); setProductQuery(product.name); setSelectionError(''); setSuggestionsOpen(false); }}><strong>{product.name}</strong><small>{product.sku}</small></button>)}</div>}<input type="hidden" name="productId" value={selectedProductId} /></label>{selectionError && <div className="alert error" role="alert">{selectionError}</div>}<div className="form-grid"><label>Quantidade inicial<input name="quantity" type="number" min="0" step="0.001" defaultValue="0" required /></label><label>Estoque mínimo<input name="minimumStock" type="number" min="0" step="0.001" defaultValue="0" required /></label></div><label className="toggle-field"><input name="lowStockAlertEnabled" type="checkbox" /><span><strong>Ativar alerta de estoque baixo</strong><small>Notificar quando o saldo disponível atingir o mínimo informado.</small></span></label></>}
    {(kind === 'quote' || kind === 'service') && <><label>Cliente<select key={customers.length} name="customerId" defaultValue={formValue(initialRow, 'customerId')} required><option value="">Selecione</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></label><label>Número<input name="number" defaultValue={formValue(initialRow, 'number')} required maxLength={64} /></label>{kind === 'quote' ? <><div className="form-grid"><label>Validade<input name="validUntil" type="datetime-local" defaultValue={dateTimeInput(formValue(initialRow, 'validUntil'))} required /></label><label>Total<input name="total" type="number" min="0" step="0.01" defaultValue={formValue(initialRow, 'total')} required /></label></div><label>Descrição<input name="description" defaultValue={description} maxLength={500} /></label></> : <><label>Agendamento<input name="scheduledAt" type="datetime-local" defaultValue={dateTimeInput(formValue(initialRow, 'scheduledAt'))} required /></label><label>Endereço<input name="address" defaultValue={address} required maxLength={300} /></label></>}</>}
    <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancelar</button><button className="primary">{editing ? 'Salvar alterações' : 'Salvar cadastro'}</button></div></form></div>;
}

function StockAdjustmentModal({ stock, onClose, onSaved }: { stock: StockOption; onClose: () => void; onSaved: () => Promise<void> }) {
  const [error, setError] = useState(''); const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setSaving(true); const data = new FormData(event.currentTarget);
    const physical = data.get('physical'); const minimumStock = data.get('minimumStock'); const reasonValue = data.get('reason');
    try { await api(`/inventory/stock/${stock.id}`, { method: 'PATCH', body: JSON.stringify({ physical: typeof physical === 'string' ? physical : '', minimumStock: typeof minimumStock === 'string' ? minimumStock : '', lowStockAlertEnabled: data.get('lowStockAlertEnabled') === 'on', reason: typeof reasonValue === 'string' && reasonValue.trim() ? reasonValue : undefined }) }); await onSaved(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível ajustar o estoque.'); }
    finally { setSaving(false); }
  }
  const available = Number(stock.physical) - Number(stock.reserved);
  return <div className="modal-backdrop" onMouseDown={onClose}><form className="modal" onSubmit={submit} onMouseDown={(event) => event.stopPropagation()}><div className="modal-head"><div><p className="kicker">Configuração e ajuste</p><h2>{stock.product.name}</h2></div><button type="button" onClick={onClose}>×</button></div><div className="detail-metrics"><div><span>Depósito</span><strong>{stock.warehouse.name}</strong></div><div><span>Físico atual</span><strong>{Number(stock.physical).toLocaleString('pt-BR')}</strong></div><div><span>Disponível</span><strong>{available.toLocaleString('pt-BR')}</strong></div></div><div className="form-grid"><label>Novo saldo físico<input name="physical" type="number" min={stock.reserved} step="0.001" defaultValue={stock.physical} required /></label><label>Estoque mínimo<input name="minimumStock" type="number" min="0" step="0.001" defaultValue={stock.minimumStock} required /></label></div><label className="toggle-field"><input name="lowStockAlertEnabled" type="checkbox" defaultChecked={stock.lowStockAlertEnabled} /><span><strong>Ativar alerta de estoque baixo</strong><small>O item só aparecerá nos alertas quando esta opção estiver ativada.</small></span></label><label>Motivo do ajuste de quantidade<input name="reason" minLength={3} maxLength={500} placeholder="Obrigatório somente se o saldo físico mudar" /></label><p className="table-note">Configurar o alerta não altera o saldo. Se a quantidade mudar, a diferença será registrada no histórico de movimentações.</p>{error && <div className="alert error">{error}</div>}<div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancelar</button><button className="primary" disabled={saving}>{saving ? 'Salvando…' : 'Salvar alterações'}</button></div></form></div>;
}
function money(value: number) { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value); }
