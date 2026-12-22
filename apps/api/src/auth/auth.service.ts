import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { PrismaService } from '../database/prisma.service';
import type { PasswordChangeInput, ProfileUpdateInput } from '../validation/schemas';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async login(email: string, password: string, ipAddress?: string, userAgent?: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      include: { memberships: { orderBy: { isDefault: 'desc' }, take: 1 } },
    });
    if (!user || user.status !== 'ACTIVE' || (user.lockedUntil && user.lockedUntil > new Date())) throw new UnauthorizedException('Credenciais inválidas');
    if (!(await argon2.verify(user.passwordHash, password))) {
      const failures = user.failedLogins + 1;
      await this.prisma.user.update({ where: { id: user.id }, data: { failedLogins: failures, lockedUntil: failures >= 5 ? new Date(Date.now() + 15 * 60_000) : null } });
      throw new UnauthorizedException('Credenciais inválidas');
    }
    const membership = user.memberships[0];
    if (!membership) throw new UnauthorizedException('Usuário sem empresa ativa');
    const rawToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + Number(process.env.SESSION_TTL_HOURS ?? 12) * 3_600_000);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } }),
      this.prisma.session.create({ data: { tokenHash: this.hash(rawToken), userId: user.id, organizationId: membership.organizationId, branchId: membership.branchId, expiresAt, ipAddress, userAgent } }),
    ]);
    return { rawToken, expiresAt, user: this.publicUser(user), organizationId: membership.organizationId, branchId: membership.branchId };
  }

  async logout(rawToken?: string) {
    if (rawToken) await this.prisma.session.updateMany({ where: { tokenHash: this.hash(rawToken), revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async authenticate(rawToken?: string) {
    if (!rawToken) return null;
    const session = await this.prisma.session.findFirst({
      where: { tokenHash: this.hash(rawToken), revokedAt: null, expiresAt: { gt: new Date() } },
      include: { user: { select: { id: true, name: true, email: true, birthDate: true, profileImage: true, status: true } } },
    });
    if (!session) return null;
    const userRoles = await this.prisma.userRole.findMany({
      where: { userId: session.userId, role: { organizationId: session.organizationId } },
      include: { role: { include: { permissions: { include: { permission: true } } } } },
    });
    return { ...session, user: { ...session.user, userRoles } };
  }

  async updateProfile(userId: string, organizationId: string, sessionId: string, body: ProfileUpdateInput) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      const after = await tx.user.update({
        where: { id: userId },
        data: {
          name: body.name,
          ...(body.birthDate !== undefined && { birthDate: body.birthDate ? new Date(`${body.birthDate}T00:00:00.000Z`) : null }),
          ...(body.profileImage !== undefined && { profileImage: body.profileImage }),
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId, actorUserId: userId, action: 'UPDATE', entity: 'UserProfile', entityId: userId, sessionId,
          before: { name: before.name, birthDate: before.birthDate?.toISOString().slice(0, 10) ?? null, hasProfileImage: Boolean(before.profileImage) },
          after: { name: after.name, birthDate: after.birthDate?.toISOString().slice(0, 10) ?? null, hasProfileImage: Boolean(after.profileImage) },
        },
      });
      return this.publicUser(after);
    });
  }

  async changePassword(userId: string, organizationId: string, sessionId: string, body: PasswordChangeInput) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(await argon2.verify(user.passwordHash, body.currentPassword))) throw new UnauthorizedException('A senha atual está incorreta.');
    if (await argon2.verify(user.passwordHash, body.newPassword)) throw new BadRequestException('A nova senha deve ser diferente da senha atual.');
    const passwordHash = await argon2.hash(body.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { passwordHash, failedLogins: 0, lockedUntil: null } });
      await tx.session.updateMany({ where: { userId, id: { not: sessionId }, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.auditLog.create({ data: { organizationId, actorUserId: userId, action: 'UPDATE', entity: 'UserPassword', entityId: userId, sessionId, after: { otherSessionsRevoked: true } } });
    });
    return { success: true, message: 'Senha alterada com sucesso.' };
  }

  private publicUser(user: { id: string; name: string; email: string; birthDate?: Date | null; profileImage?: string | null }) {
    return { id: user.id, name: user.name, email: user.email, birthDate: user.birthDate ?? null, profileImage: user.profileImage ?? null };
  }

  private hash(value: string) { return createHash('sha256').update(value).digest('hex'); }
}
