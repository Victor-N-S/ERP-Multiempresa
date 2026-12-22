import { z } from 'zod';

const trimmed = z.string().trim().min(1);
const uuid = z.string().uuid();
const positiveDecimal = z.string().regex(/^\d+(\.\d{1,4})?$/, 'Informe um número decimal positivo.');

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(128),
}).strict();

const birthDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data de nascimento válida.').refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().startsWith(value) && parsed <= new Date();
}, 'A data de nascimento não pode ser futura.');

const profileImage = z.string()
  .max(90_000, 'A foto de perfil deve ter no máximo 90 KB após o processamento.')
  .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, 'Use uma imagem JPEG, PNG ou WebP válida.');

export const profileUpdateSchema = z.object({
  name: trimmed.max(160),
  birthDate: birthDate.nullable().optional(),
  profileImage: profileImage.nullable().optional(),
}).strict();

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(8).max(128),
  newPassword: z.string().min(10).max(128)
    .regex(/[a-z]/, 'A nova senha deve conter uma letra minúscula.')
    .regex(/[A-Z]/, 'A nova senha deve conter uma letra maiúscula.')
    .regex(/\d/, 'A nova senha deve conter um número.')
    .regex(/[^A-Za-z0-9]/, 'A nova senha deve conter um caractere especial.'),
  confirmPassword: z.string().min(10).max(128),
}).strict().refine((value) => value.newPassword === value.confirmPassword, {
  path: ['confirmPassword'], message: 'A confirmação da nova senha não confere.',
});

export const partySchema = z.object({
  type: z.enum(['INDIVIDUAL', 'COMPANY']),
  name: trimmed.max(160),
  document: z.string().trim().max(32).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  phone: z.string().trim().max(32).optional(),
}).strict();

export const productSchema = z.object({
  sku: trimmed.max(64),
  name: trimmed.max(160),
  kind: z.enum(['SIMPLE', 'COMPOSITE', 'SERVICE']).optional(),
  unit: trimmed.max(16).optional(),
  salePrice: positiveDecimal.optional(),
  categoryId: uuid.optional(),
}).strict();

export const compositionSchema = z.object({
  version: z.number().int().positive(),
  laborMinutes: z.number().int().nonnegative().optional(),
  items: z.array(z.object({
    componentId: uuid,
    quantity: positiveDecimal,
    allowSubstitute: z.boolean().optional(),
  }).strict()).min(1),
}).strict();

export const serviceSchema = z.object({
  code: trimmed.max(64),
  name: trimmed.max(160),
  description: z.string().trim().max(2000).optional(),
  basePrice: positiveDecimal.optional(),
  estimatedMinutes: z.number().int().nonnegative().optional(),
}).strict();

export const warehouseSchema = z.object({
  code: trimmed.max(64),
  name: trimmed.max(160),
  branchId: uuid,
}).strict();

export const stockAdjustmentSchema = z.object({
  physical: positiveDecimal,
  minimumStock: positiveDecimal,
  lowStockAlertEnabled: z.boolean(),
  reason: z.string().trim().min(3).max(500).optional(),
}).strict();

export const stockCreateSchema = z.object({
  warehouseId: uuid,
  productId: uuid,
  quantity: positiveDecimal,
  minimumStock: positiveDecimal,
  lowStockAlertEnabled: z.boolean(),
}).strict();

export const purchaseSchema = z.object({
  warehouseId: uuid,
  supplierId: uuid,
  number: trimmed.max(64),
  items: z.array(z.object({
    productId: uuid,
    quantity: positiveDecimal,
    unitCost: positiveDecimal,
  }).strict()).min(1),
}).strict();

export const receiptSchema = z.object({
  receiptNumber: trimmed.max(64),
  items: z.array(z.object({
    itemId: uuid,
    quantity: positiveDecimal,
    lotCode: trimmed.max(64),
    expiresAt: z.iso.datetime().optional(),
  }).strict()).min(1),
}).strict();

export const idSchema = uuid;
export const batchDeleteSchema = z.object({ ids: z.array(uuid).min(1).max(100) }).strict();

export const companySchema = z.object({
  legalName: trimmed.max(200), tradeName: z.string().trim().max(160).optional(),
  document: z.string().trim().min(11).max(18), branchCode: trimmed.max(32), branchName: trimmed.max(120),
}).strict();

export const organizationUpdateSchema = z.object({
  legalName: trimmed.max(200).optional(), tradeName: z.string().trim().max(160).optional(),
  document: z.string().trim().min(11).max(18).optional(), timezone: trimmed.max(64).optional(), currency: z.string().trim().length(3).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'Informe ao menos um campo.');

export const branchSchema = z.object({ code: trimmed.max(32), name: trimmed.max(120), timezone: trimmed.max(64).optional() }).strict();
export const roleSchema = z.object({ code: trimmed.max(64), name: trimmed.max(120), permissions: z.array(trimmed).min(1) }).strict();
export const userSchema = z.object({ name: trimmed.max(160), email: z.string().trim().toLowerCase().email(), password: z.string().min(10).max(128), branchId: uuid, roleId: uuid }).strict();
export const roleAssignmentSchema = z.object({ roleId: uuid }).strict();

export const cashRegisterSchema = z.object({ branchId: uuid, code: trimmed.max(32), name: trimmed.max(120) }).strict();
export const cashOpenSchema = z.object({ openingAmount: positiveDecimal }).strict();
export const cashCloseSchema = z.object({ closingAmount: positiveDecimal }).strict();
export const quoteConversionSchema = z.object({ projectCode: trimmed.max(64), projectName: trimmed.max(160) }).strict();
export const serviceMaterialSchema = z.object({ warehouseId: uuid, productId: uuid, quantity: positiveDecimal, unitCost: positiveDecimal.optional() }).strict();
export const deliveryCompleteSchema = z.object({ receivedBy: trimmed.max(160), proofObjectKey: z.string().trim().max(500).optional(), notes: z.string().trim().max(1000).optional() }).strict();
export const deliveryCreateSchema = z.object({ saleId: uuid, recipient: trimmed.max(160), phone: z.string().trim().max(32).optional(), address: z.record(z.string(), z.unknown()), scheduledAt: z.iso.datetime() }).strict();

export const saleSchema = z.object({
  branchId: uuid, warehouseId: uuid, number: trimmed.max(64), customerId: uuid.optional(), cashSessionId: uuid.optional(), deliveryDate: z.iso.datetime().optional(), discount: positiveDecimal.optional(),
  items: z.array(z.object({ productId: uuid, quantity: positiveDecimal, unitPrice: positiveDecimal, unitCost: positiveDecimal }).strict()).min(1),
  payments: z.array(z.object({ method: trimmed.max(64), amount: positiveDecimal, installments: z.number().int().min(1).max(48).optional() }).strict()).optional().default([]),
  status: z.enum(['DRAFT', 'PAID']).optional().default('PAID'),
}).strict().superRefine((value, context) => {
  if (value.status === 'PAID' && value.payments.length === 0) context.addIssue({ code: 'custom', path: ['payments'], message: 'Pedidos aprovados exigem ao menos um pagamento.' });
});
export const cancellationSchema = z.object({ reason: trimmed.min(3).max(500) }).strict();
export const financialAccountSchema = z.object({ branchId: uuid.optional(), code: trimmed.max(64), name: trimmed.max(160), type: trimmed.max(64), openingBalance: positiveDecimal.optional() }).strict();
export const titleSchema = z.object({ customerId: uuid.optional(), supplierId: uuid.optional(), originType: trimmed.max(64), originId: trimmed.max(128), description: trimmed.max(500), amount: positiveDecimal, dueDate: z.iso.datetime() }).strict();
export const settlementSchema = z.object({ accountId: uuid, amount: positiveDecimal, occurredAt: z.iso.datetime().optional() }).strict();
export const receivableUpdateSchema = z.object({ description: trimmed.max(500), amount: positiveDecimal, dueDate: z.iso.datetime() }).strict();
export const payableUpdateSchema = z.object({ supplierId: uuid.optional(), description: trimmed.max(500), amount: positiveDecimal, dueDate: z.iso.datetime() }).strict();
export const projectSchema = z.object({ customerId: uuid, code: trimmed.max(64), name: trimmed.max(160), budgetedCost: positiveDecimal.optional(), revenue: positiveDecimal.optional() }).strict();
export const serviceOrderSchema = z.object({ customerId: uuid, projectId: uuid.optional(), number: trimmed.max(64), scheduledAt: z.iso.datetime(), address: z.record(z.string(), z.unknown()) }).strict();
export const quoteSchema = z.object({ customerId: uuid, number: trimmed.max(64), validUntil: z.iso.datetime(), total: positiveDecimal, snapshot: z.record(z.string(), z.unknown()) }).strict();
export const quoteVersionSchema = z.object({ version: z.number().int().positive(), snapshot: z.record(z.string(), z.unknown()), total: positiveDecimal }).strict();
export const contractSchema = z.object({ customerId: uuid, number: trimmed.max(64), startsAt: z.iso.datetime(), endsAt: z.iso.datetime(), frequency: trimmed.max(64), amount: positiveDecimal, autoRenew: z.boolean().optional() }).strict();
export const serviceCompleteSchema = z.object({ workedMinutes: z.number().int().nonnegative(), signatureKey: z.string().trim().max(500).optional() }).strict();
export const fiscalIssueSchema = z.object({ branchId: uuid, originType: trimmed.max(64), originId: trimmed.max(128), documentType: z.enum(['NFE', 'NFCE', 'NFSE']), idempotencyKey: trimmed.max(128), payload: z.record(z.string(), z.unknown()) }).strict();

export type LoginInput = z.infer<typeof loginSchema>;
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;
export type PartyInput = z.infer<typeof partySchema>;
export type ProductInput = z.infer<typeof productSchema>;
export type CompositionInput = z.infer<typeof compositionSchema>;
export type ServiceInput = z.infer<typeof serviceSchema>;
export type WarehouseInput = z.infer<typeof warehouseSchema>;
export type StockAdjustmentInput = z.infer<typeof stockAdjustmentSchema>;
export type StockCreateInput = z.infer<typeof stockCreateSchema>;
export type PurchaseInput = z.infer<typeof purchaseSchema>;
export type ReceiptInput = z.infer<typeof receiptSchema>;
export type CompanyInput = z.infer<typeof companySchema>;
export type OrganizationUpdateInput = z.infer<typeof organizationUpdateSchema>;
export type BranchInput = z.infer<typeof branchSchema>;
export type RoleInput = z.infer<typeof roleSchema>;
export type UserInput = z.infer<typeof userSchema>;
export type RoleAssignmentInput = z.infer<typeof roleAssignmentSchema>;
export type CashRegisterInput = z.infer<typeof cashRegisterSchema>;
export type CashOpenInput = z.infer<typeof cashOpenSchema>;
export type CashCloseInput = z.infer<typeof cashCloseSchema>;
export type QuoteConversionInput = z.infer<typeof quoteConversionSchema>;
export type ServiceMaterialInput = z.infer<typeof serviceMaterialSchema>;
export type DeliveryCompleteInput = z.infer<typeof deliveryCompleteSchema>;
export type DeliveryCreateInput = z.infer<typeof deliveryCreateSchema>;
export type SaleInput = z.infer<typeof saleSchema>;
export type CancellationInput = z.infer<typeof cancellationSchema>;
export type FinancialAccountInput = z.infer<typeof financialAccountSchema>;
export type TitleInput = z.infer<typeof titleSchema>;
export type SettlementInput = z.infer<typeof settlementSchema>;
export type ReceivableUpdateInput = z.infer<typeof receivableUpdateSchema>;
export type PayableUpdateInput = z.infer<typeof payableUpdateSchema>;
export type ProjectInput = z.infer<typeof projectSchema>;
export type ServiceOrderInput = z.infer<typeof serviceOrderSchema>;
export type QuoteInput = z.infer<typeof quoteSchema>;
export type QuoteVersionInput = z.infer<typeof quoteVersionSchema>;
export type ContractInput = z.infer<typeof contractSchema>;
export type ServiceCompleteInput = z.infer<typeof serviceCompleteSchema>;
export type FiscalIssueInput = z.infer<typeof fiscalIssueSchema>;
export type BatchDeleteInput = z.infer<typeof batchDeleteSchema>;
