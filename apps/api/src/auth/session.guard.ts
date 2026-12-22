import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service';

export type AuthenticatedUser = { id: string; name: string; email: string; birthDate: Date | null; profileImage: string | null };
export type AuthenticatedRequest = Request & { auth?: { userId: string; organizationId: string; branchId: string | null; permissions: string[]; sessionId: string; user: AuthenticatedUser } };

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const cookieName = process.env.SESSION_COOKIE_NAME ?? 'alan_session';
    const session = await this.authService.authenticate(request.cookies?.[cookieName] as string | undefined);
    if (!session || session.user.status !== 'ACTIVE') throw new UnauthorizedException('Sessão inválida ou expirada');
    request.auth = {
      userId: session.userId, organizationId: session.organizationId, branchId: session.branchId, sessionId: session.id,
      permissions: [...new Set(session.user.userRoles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.code)))],
      user: { id: session.user.id, name: session.user.name, email: session.user.email, birthDate: session.user.birthDate, profileImage: session.user.profileImage },
    };
    return true;
  }
}
