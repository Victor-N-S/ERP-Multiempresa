import { z } from 'zod';

export const uuidSchema = z.string().uuid();
export const emailSchema = z.string().trim().toLowerCase().email();
export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type ApiError = { code: string; message: string; correlationId?: string; details?: unknown };
export type Paginated<T> = { data: T[]; page: number; pageSize: number; total: number };

export const SYSTEM_ROLES = [
  'ADMINISTRADOR', 'GESTOR', 'VENDEDOR_CAIXA', 'ESTOQUISTA', 'FINANCEIRO',
  'PAISAGISTA_TECNICO', 'ENTREGADOR', 'CONTADOR',
] as const;
