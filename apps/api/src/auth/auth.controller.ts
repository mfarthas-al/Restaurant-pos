import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import {
  CodeRequest,
  LoginRequest,
  PasswordResetConfirm,
  PasswordResetRequest,
  ReauthRequest,
  type LoginResponse,
  type Me,
} from '@pos/contracts';
import type { Request, Response } from 'express';
import { ApiError } from '../infra/errors';
import { clearSessionCookie, parseBody, setSessionCookie } from '../infra/http';
import { API_CONFIG, type ApiConfig } from '../infra/tokens';
import { AuthService } from './auth.service';
import { Sessions } from './sessions';

/** B-12 back-office sign-in (doc 19). State-changing requests must be JSON (CSRF guard). */
function requireJson(req: Request): void {
  if (!req.is('application/json')) throw new ApiError('VALIDATION_FAILED', 'Send JSON');
}

@Controller()
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(Sessions) private readonly sessions: Sessions,
    @Inject(API_CONFIG) private readonly cfg: ApiConfig,
  ) {}

  @Post('auth/login')
  @HttpCode(200)
  async login(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ): Promise<LoginResponse> {
    requireJson(req);
    const { email, password } = parseBody(LoginRequest, body);
    const r = await this.auth.login(email, password, req.headers['user-agent']);
    setSessionCookie(res, r.token, this.sessions.maxAgeSeconds, this.cfg.secureCookies);
    return r.body;
  }

  @Post('auth/mfa/verify')
  @HttpCode(200)
  async verify(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ): Promise<{ me: Me }> {
    requireJson(req);
    const { code } = parseBody(CodeRequest, body);
    const ctx = await this.sessions.require(req, 'mfa');
    const r = await this.auth.verifySignInCode(ctx, code);
    setSessionCookie(res, r.token, this.sessions.maxAgeSeconds, this.cfg.secureCookies);
    return { me: r.me };
  }

  @Post('auth/mfa/resend')
  @HttpCode(200)
  async resend(@Req() req: Request): Promise<{ emailHint: string }> {
    requireJson(req);
    return this.auth.resendSignInCode(await this.sessions.require(req, 'mfa'));
  }

  @Post('auth/logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    requireJson(req);
    const ctx = await this.sessions.resolve(req);
    if (ctx) await this.auth.logout(ctx);
    clearSessionCookie(res, this.cfg.secureCookies);
  }

  @Get('me')
  async me(@Req() req: Request): Promise<Me> {
    return this.auth.me(await this.sessions.require(req));
  }

  @Post('auth/password-reset')
  @HttpCode(202)
  async passwordReset(@Req() req: Request, @Body() body: unknown): Promise<{ sent: true }> {
    requireJson(req);
    await this.auth.requestPasswordReset(parseBody(PasswordResetRequest, body).email);
    return { sent: true };
  }

  @Post('auth/password-reset/confirm')
  @HttpCode(204)
  async passwordResetConfirm(@Req() req: Request, @Body() body: unknown): Promise<void> {
    requireJson(req);
    const { token, password } = parseBody(PasswordResetConfirm, body);
    await this.auth.confirmPasswordReset(token, password);
  }

  @Post('auth/reauth')
  @HttpCode(200)
  async reauth(@Req() req: Request, @Body() body: unknown): Promise<{ emailHint: string }> {
    requireJson(req);
    const { password } = parseBody(ReauthRequest, body);
    return this.auth.startReauth(await this.sessions.require(req), password);
  }

  @Post('auth/reauth/verify')
  @HttpCode(200)
  async reauthVerify(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ): Promise<{ me: Me }> {
    requireJson(req);
    const { code } = parseBody(CodeRequest, body);
    const r = await this.auth.finishReauth(await this.sessions.require(req), code);
    setSessionCookie(res, r.token, this.sessions.maxAgeSeconds, this.cfg.secureCookies);
    return { me: r.me };
  }

  @Post('auth/recovery')
  @HttpCode(202)
  async recovery(@Req() req: Request, @Body() body: unknown): Promise<{ sent: true }> {
    requireJson(req);
    await this.auth.requestRecovery(parseBody(PasswordResetRequest, body).email);
    return { sent: true };
  }
}
