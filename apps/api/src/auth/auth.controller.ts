import { Body, Controller, Get, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { AuthenticatedRequest, SessionGuard } from './session.guard';
import { loginSchema, passwordChangeSchema, profileUpdateSchema, type LoginInput, type PasswordChangeInput, type ProfileUpdateInput } from '../validation/schemas';
import { ZodValidationPipe } from '../validation/zod-validation.pipe';

@ApiTags('Autenticação')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  async login(@Body(new ZodValidationPipe(loginSchema)) body: LoginInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.login(body.email, body.password, req.ip, req.headers['user-agent']);
    res.cookie(process.env.SESSION_COOKIE_NAME ?? 'alan_session', result.rawToken, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', expires: result.expiresAt, path: '/' });
    return { expiresAt: result.expiresAt, user: result.user, organizationId: result.organizationId, branchId: result.branchId };
  }

  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const name = process.env.SESSION_COOKIE_NAME ?? 'alan_session';
    await this.authService.logout(req.cookies?.[name] as string | undefined);
    res.clearCookie(name, { path: '/' });
    return { success: true };
  }

  @Get('me') @UseGuards(SessionGuard)
  me(@Req() req: AuthenticatedRequest) { return req.auth; }

  @Patch('profile') @UseGuards(SessionGuard)
  updateProfile(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(profileUpdateSchema)) body: ProfileUpdateInput) {
    return this.authService.updateProfile(req.auth!.userId, req.auth!.organizationId, req.auth!.sessionId, body);
  }

  @Patch('password') @UseGuards(SessionGuard)
  changePassword(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(passwordChangeSchema)) body: PasswordChangeInput) {
    return this.authService.changePassword(req.auth!.userId, req.auth!.organizationId, req.auth!.sessionId, body);
  }
}
