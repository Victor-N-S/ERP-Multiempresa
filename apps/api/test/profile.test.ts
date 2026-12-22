import { UnauthorizedException } from '@nestjs/common';
import argon2 from 'argon2';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../src/auth/auth.service';
import type { PrismaService } from '../src/database/prisma.service';

describe('perfil do usuário autenticado', () => {
  it('atualiza os dados pessoais e registra auditoria sem armazenar a imagem no log', async () => {
    const before = { id: 'user-a', name: 'Nome antigo', email: 'admin@alan.local', birthDate: null, profileImage: null };
    const after = { ...before, name: 'Alan Silva', birthDate: new Date('1990-05-12T00:00:00.000Z'), profileImage: 'data:image/jpeg;base64,Zm90bw==' };
    const auditCreate = vi.fn().mockResolvedValue({ id: 'audit-a' });
    const transaction = vi.fn((callback: (tx: unknown) => unknown) => callback({
      user: { findUniqueOrThrow: vi.fn().mockResolvedValue(before), update: vi.fn().mockResolvedValue(after) },
      auditLog: { create: auditCreate },
    }));
    const service = new AuthService({ $transaction: transaction } as unknown as PrismaService);

    const result = await service.updateProfile('user-a', 'org-a', 'session-a', { name: 'Alan Silva', birthDate: '1990-05-12', profileImage: after.profileImage });

    expect(result).toMatchObject({ name: 'Alan Silva', birthDate: after.birthDate, profileImage: after.profileImage });
    expect(auditCreate.mock.calls[0]?.[0]).toMatchObject({ data: { entity: 'UserProfile', before: { hasProfileImage: false }, after: { hasProfileImage: true } } });
    expect(JSON.stringify(auditCreate.mock.calls[0]?.[0])).not.toContain(after.profileImage);
  });

  it('troca a senha, revoga somente as outras sessões e registra auditoria', async () => {
    const currentHash = await argon2.hash('Atual@12345');
    const sessionUpdateMany = vi.fn().mockResolvedValue({ count: 2 });
    const auditCreate = vi.fn().mockResolvedValue({ id: 'audit-a' });
    const transaction = vi.fn((callback: (tx: unknown) => unknown) => callback({
      user: { update: vi.fn().mockResolvedValue({ id: 'user-a' }) },
      session: { updateMany: sessionUpdateMany },
      auditLog: { create: auditCreate },
    }));
    const service = new AuthService({ user: { findUnique: vi.fn().mockResolvedValue({ id: 'user-a', passwordHash: currentHash }) }, $transaction: transaction } as unknown as PrismaService);

    await expect(service.changePassword('user-a', 'org-a', 'session-a', { currentPassword: 'Atual@12345', newPassword: 'Nova@123456', confirmPassword: 'Nova@123456' })).resolves.toMatchObject({ success: true });
    expect(sessionUpdateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-a', id: { not: 'session-a' }, revokedAt: null } }));
    expect(JSON.stringify(auditCreate.mock.calls[0]?.[0])).toContain('UserPassword');
  });

  it('rejeita a troca quando a senha atual está incorreta', async () => {
    const currentHash = await argon2.hash('Atual@12345');
    const service = new AuthService({ user: { findUnique: vi.fn().mockResolvedValue({ id: 'user-a', passwordHash: currentHash }) } } as unknown as PrismaService);

    await expect(service.changePassword('user-a', 'org-a', 'session-a', { currentPassword: 'Errada@12345', newPassword: 'Nova@123456', confirmPassword: 'Nova@123456' })).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
