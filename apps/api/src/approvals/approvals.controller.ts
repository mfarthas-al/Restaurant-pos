import { Body, Controller, HttpCode, Inject, Post, Req } from '@nestjs/common';
import { OverrideRequest, type OverrideResponse } from '@pos/contracts';
import type { Request } from 'express';
import { Sessions } from '../auth/sessions';
import { ApiError } from '../infra/errors';
import { parseBody } from '../infra/http';
import { ApprovalsService } from './approvals.service';

/** P-14 approval sheet, cloud side (doc 19): `POST /auth/override` → single-use token, 60 s. */
@Controller()
export class ApprovalsController {
  constructor(
    @Inject(ApprovalsService) private readonly approvals: ApprovalsService,
    @Inject(Sessions) private readonly sessions: Sessions,
  ) {}

  @Post('auth/override')
  @HttpCode(200)
  async override(@Req() req: Request, @Body() body: unknown): Promise<OverrideResponse> {
    if (!req.is('application/json')) throw new ApiError('VALIDATION_FAILED', 'Send JSON');
    const input = parseBody(OverrideRequest, body);
    return this.approvals.override(await this.sessions.require(req), input);
  }
}
