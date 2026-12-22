const base = process.env.API_URL ?? 'http://localhost:3001/api/v1';
let cookie = '';

async function request(path, options = {}) {
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...options.headers },
  });
  const setCookie = response.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';', 1)[0];
  const contentType = response.headers.get('content-type') ?? '';
  const payload = contentType.includes('json') ? await response.json() : await response.text();
  if (!response.ok) throw new Error(`${options.method ?? 'GET'} ${path}: ${response.status} ${JSON.stringify(payload)}`);
  return { status: response.status, payload };
}

const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) });
const stamp = Date.now().toString(36).toUpperCase();
const iso = new Date(Date.now() + 86_400_000).toISOString();
const summary = {};

summary.login = (await post('/auth/login', { email: 'admin@alan.local', password: 'Alan@123456' })).status;
const organization = (await request('/organization/current')).payload;
const branchId = organization.branches[0].id;

const customer = (await post('/catalog/customers', { type: 'INDIVIDUAL', name: `Cliente E2E ${stamp}`, email: `cliente.${stamp.toLowerCase()}@example.local` })).payload;
const supplier = (await post('/catalog/suppliers', { type: 'COMPANY', name: `Fornecedor E2E ${stamp}`, email: `fornecedor.${stamp.toLowerCase()}@example.local` })).payload;
const product = (await post('/catalog/products', { sku: `SKU-${stamp}`, name: `Produto E2E ${stamp}`, kind: 'SIMPLE', unit: 'UN', salePrice: '30.00' })).payload;
const warehouse = (await post('/inventory/warehouses', { branchId, code: `DEP-${stamp}`, name: `Depósito E2E ${stamp}` })).payload;
const initialStock = (await post('/inventory/stock', { warehouseId: warehouse.id, productId: product.id, quantity: '0', minimumStock: '3', lowStockAlertEnabled: true })).payload;

const purchase = (await post('/inventory/purchases', { warehouseId: warehouse.id, supplierId: supplier.id, number: `PC-${stamp}`, items: [{ productId: product.id, quantity: '5', unitCost: '10.00' }] })).payload;
const receipt = (await post(`/inventory/purchases/${purchase.id}/receive`, { receiptNumber: `REC-${stamp}`, items: [{ itemId: purchase.items[0].id, quantity: '5', lotCode: `LOT-${stamp}`, expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString() }] })).payload;

const register = (await post('/operations/cash/registers', { branchId, code: `CX-${stamp}`, name: `Caixa E2E ${stamp}` })).payload;
const cashSession = (await post(`/operations/cash/registers/${register.id}/open`, { openingAmount: '100.00' })).payload;
const sale = (await post('/operations/sales', { branchId, warehouseId: warehouse.id, number: `VD-${stamp}`, customerId: customer.id, cashSessionId: cashSession.id, discount: '0', items: [{ productId: product.id, quantity: '1', unitPrice: '30.00', unitCost: '10.00' }], payments: [{ method: 'CASH', amount: '30.00', installments: 1 }] })).payload;

const delivery = (await post('/operations/deliveries', { saleId: sale.id, recipient: customer.name, address: { logradouro: 'Rua Fictícia', municipio: 'Camaçari', uf: 'BA' }, scheduledAt: iso })).payload;
const delivered = (await post(`/operations/deliveries/${delivery.id}/complete`, { receivedBy: 'Pessoa Fictícia', notes: 'Validação E2E' })).payload;

const account = (await post('/operations/finance/accounts', { branchId, code: `CTA-${stamp}`, name: `Conta E2E ${stamp}`, type: 'CASH', openingBalance: '0' })).payload;
const receivable = (await post('/operations/finance/receivables', { customerId: customer.id, originType: 'E2E', originId: stamp, description: 'Recebível E2E', amount: '25.00', dueDate: iso })).payload;
const received = (await post(`/operations/finance/receivables/${receivable.id}/settle`, { accountId: account.id, amount: '25.00' })).payload;
const payable = (await post('/operations/finance/payables', { supplierId: supplier.id, originType: 'E2E', originId: stamp, description: 'Pagável E2E', amount: '15.00', dueDate: iso })).payload;
const paid = (await post(`/operations/finance/payables/${payable.id}/settle`, { accountId: account.id, amount: '15.00' })).payload;

const quote = (await post('/operations/quotes', { customerId: customer.id, number: `ORC-${stamp}`, validUntil: iso, total: '800.00', snapshot: { description: 'Jardim E2E' } })).payload;
const project = (await post(`/operations/quotes/${quote.id}/convert`, { projectCode: `PRJ-${stamp}`, projectName: `Projeto E2E ${stamp}` })).payload;
const serviceOrder = (await post('/operations/service-orders', { customerId: customer.id, projectId: project.id, number: `OS-${stamp}`, scheduledAt: iso, address: { logradouro: 'Rua Fictícia', municipio: 'Camaçari', uf: 'BA' } })).payload;
const material = (await post(`/operations/service-orders/${serviceOrder.id}/materials`, { warehouseId: warehouse.id, productId: product.id, quantity: '1', unitCost: '10.00' })).payload;
const completedOrder = (await post(`/operations/service-orders/${serviceOrder.id}/complete`, { workedMinutes: 90, signatureKey: `proof/${stamp}` })).payload;

const fiscal = (await post('/fiscal/documents', { branchId, originType: 'SALE', originId: sale.id, documentType: 'NFE', idempotencyKey: `fiscal-${stamp}`, payload: { emitente: { cnpj: '00000000000000', inscricaoEstadual: 'HOMOLOGACAO', regimeTributario: 'SIMPLES_NACIONAL' }, itens: [{ ncm: '00000000', cfop: '5102', csosn: '102', total: '30.00' }], total: '30.00', ambiente: 'HOMOLOGACAO' } })).payload;
const cancelled = (await post(`/operations/sales/${sale.id}/cancel`, { reason: 'Encerramento do cenário E2E' })).payload;
const closedCash = (await post(`/operations/cash/sessions/${cashSession.id}/close`, { closingAmount: '130.00' })).payload;

const reportFrom = new Date(Date.now() - 86_400_000).toISOString();
const reportTo = new Date(Date.now() + 86_400_000).toISOString();
const [stock, dashboard, audit, report] = await Promise.all([request('/inventory/stock'), request('/operations/dashboard'), request('/administration/audit'), request(`/reports/sales.csv?from=${encodeURIComponent(reportFrom)}&to=${encodeURIComponent(reportTo)}`)]);
const anonymousResponse = await fetch(`${base}/catalog/customers`);
const viewerLogin = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'viewer@alan.local', password: 'Viewer@123456' }) });
const viewerCookie = (viewerLogin.headers.get('set-cookie') ?? '').split(';', 1)[0];
const viewerCatalog = await fetch(`${base}/catalog/customers`, { headers: { cookie: viewerCookie } });

Object.assign(summary, {
  customer: customer.id, supplier: supplier.id, product: product.id, receipt: receipt.id,
  initialStock: initialStock.id,
  saleStatus: cancelled.status, deliveryStatus: delivered.status, receivableStatus: received.status,
  payableStatus: paid.status, quoteStatus: 'CONVERTED', project: project.id,
  serviceOrderStatus: completedOrder.status, material: material.id, fiscalStatus: fiscal.status,
  cashClosed: Boolean(closedCash.closedAt), stockRows: stock.payload.length,
  dashboard: dashboard.status, auditEntries: audit.payload.length, salesReport: report.status,
  anonymousProtected: anonymousResponse.status, viewerForbidden: viewerCatalog.status,
});

if (summary.saleStatus !== 'CANCELLED' || summary.deliveryStatus !== 'ENTREGUE' || summary.receivableStatus !== 'SETTLED' || summary.payableStatus !== 'SETTLED' || summary.serviceOrderStatus !== 'COMPLETED' || summary.fiscalStatus !== 'QUEUED' || !summary.cashClosed || summary.anonymousProtected !== 401 || summary.viewerForbidden !== 403) throw new Error(`Cenário incompleto: ${JSON.stringify(summary)}`);
console.log(JSON.stringify(summary, null, 2));
