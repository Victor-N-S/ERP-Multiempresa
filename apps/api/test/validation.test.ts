import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { loginSchema, partySchema, passwordChangeSchema, profileUpdateSchema, saleSchema, stockAdjustmentSchema, stockCreateSchema } from '../src/validation/schemas';
import { ZodValidationPipe } from '../src/validation/zod-validation.pipe';

describe('ZodValidationPipe', () => {
  it('normaliza email válido', () => {
    const pipe = new ZodValidationPipe(loginSchema);
    expect(pipe.transform({ email: ' ADMIN@ALAN.LOCAL ', password: 'Alan@123456' })).toMatchObject({ email: 'admin@alan.local' });
  });

  it('rejeita campos inesperados', () => {
    const pipe = new ZodValidationPipe(partySchema);
    expect(() => pipe.transform({ type: 'INDIVIDUAL', name: 'Alan', organizationId: 'injetado' })).toThrow(BadRequestException);
  });

  it('rejeita email e senha inválidos', () => {
    const pipe = new ZodValidationPipe(loginSchema);
    expect(() => pipe.transform({ email: 'invalido', password: '123' })).toThrow(BadRequestException);
  });

  it('permite orçamento sem pagamento e exige pagamento ao aprovar', () => {
    const base = { branchId: '0d8a38f1-59bc-4e54-a99c-93604d19d370', warehouseId: '1d8a38f1-59bc-4e54-a99c-93604d19d370', number: 'VEN-1', items: [{ productId: '2d8a38f1-59bc-4e54-a99c-93604d19d370', quantity: '1.000', unitPrice: '30.00', unitCost: '10.0000' }] };
    expect(saleSchema.parse({ ...base, status: 'DRAFT' })).toMatchObject({ status: 'DRAFT', payments: [] });
    expect(saleSchema.parse({ ...base, status: 'DRAFT', deliveryDate: '2026-08-10T15:00:00.000Z' })).toMatchObject({ deliveryDate: '2026-08-10T15:00:00.000Z' });
    expect(() => saleSchema.parse({ ...base, status: 'PAID' })).toThrow();
  });

  it('valida quantidade inicial e alerta individual no cadastro de estoque', () => {
    const input = { warehouseId: '1d8a38f1-59bc-4e54-a99c-93604d19d370', productId: '2d8a38f1-59bc-4e54-a99c-93604d19d370', quantity: '8.000', minimumStock: '3.000', lowStockAlertEnabled: true };
    expect(stockCreateSchema.parse(input)).toEqual(input);
    expect(() => stockCreateSchema.parse({ ...input, minimumStock: '-1' })).toThrow();
  });

  it('permite alterar apenas a configuração do alerta', () => {
    expect(stockAdjustmentSchema.parse({ physical: '8.000', minimumStock: '4.000', lowStockAlertEnabled: false })).toMatchObject({ lowStockAlertEnabled: false });
  });

  it('valida dados pessoais, foto segura e data de nascimento', () => {
    const image = `data:image/jpeg;base64,${Buffer.from('foto').toString('base64')}`;
    expect(profileUpdateSchema.parse({ name: 'Alan Silva', birthDate: '1990-05-12', profileImage: image })).toMatchObject({ name: 'Alan Silva' });
    expect(() => profileUpdateSchema.parse({ name: 'Alan', birthDate: '2990-05-12' })).toThrow();
    expect(() => profileUpdateSchema.parse({ name: 'Alan', profileImage: 'data:image/svg+xml;base64,PHN2Zz4=' })).toThrow();
  });

  it('exige senha forte e confirmação correspondente', () => {
    const valid = { currentPassword: 'Atual@12345', newPassword: 'Nova@123456', confirmPassword: 'Nova@123456' };
    expect(passwordChangeSchema.parse(valid)).toEqual(valid);
    expect(() => passwordChangeSchema.parse({ ...valid, confirmPassword: 'Outra@123456' })).toThrow();
    expect(() => passwordChangeSchema.parse({ ...valid, newPassword: 'senhafraca', confirmPassword: 'senhafraca' })).toThrow();
  });
});
