import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import {
  ChangeRoleRequest,
  CreateUserRequest,
  ReasonRequest,
  Uuid,
  type UserRow,
} from '@pos/contracts';
import type { Request } from 'express';
import { Sessions } from '../auth/sessions';
import { ApiError } from '../infra/errors';
import { parseBody } from '../infra/http';
import { UsersService, type RoleMatrix, type UserDetail } from './users.service';

function id(raw: string): string {
  if (!Uuid.safeParse(raw).success) throw new ApiError('NOT_FOUND');
  return raw;
}
function requireJson(req: Request): void {
  if (!req.is('application/json')) throw new ApiError('VALIDATION_FAILED', 'Send JSON');
}

/** B-08 Users and roles (doc 19). */
@Controller()
export class UsersController {
  constructor(
    @Inject(UsersService) private readonly users: UsersService,
    @Inject(Sessions) private readonly sessions: Sessions,
  ) {}

  @Get('users')
  async list(@Req() req: Request, @Query('branchId') branchId?: string): Promise<UserRow[]> {
    return this.users.list(await this.sessions.require(req), branchId ? id(branchId) : undefined);
  }

  @Get('users/:id')
  async get(@Req() req: Request, @Param('id') userId: string): Promise<UserDetail> {
    const ctx = await this.sessions.require(req);
    return this.users.get(ctx, id(userId));
  }

  @Get('roles')
  async roles(@Req() req: Request): Promise<RoleMatrix> {
    return this.users.roleMatrix(await this.sessions.require(req));
  }

  @Post('users')
  @HttpCode(201)
  async create(@Req() req: Request, @Body() body: unknown): Promise<UserDetail> {
    requireJson(req);
    const input = parseBody(CreateUserRequest, body);
    return this.users.create(await this.sessions.require(req), input);
  }

  @Put('users/:id/role')
  async role(
    @Req() req: Request,
    @Param('id') userId: string,
    @Body() body: unknown,
  ): Promise<UserDetail> {
    requireJson(req);
    const { role, branchId } = parseBody(ChangeRoleRequest, body);
    return this.users.changeRole(await this.sessions.require(req), id(userId), role, branchId);
  }

  @Post('users/:id/:action')
  @HttpCode(200)
  async act(
    @Req() req: Request,
    @Param('id') userId: string,
    @Param('action') action: string,
    @Body() body: unknown,
  ): Promise<UserDetail> {
    requireJson(req);
    const map = {
      'reset-pin': 'reset_pin',
      unlock: 'unlock',
      deactivate: 'deactivate',
      reactivate: 'reactivate',
    } as const;
    const a = map[action as keyof typeof map];
    if (!a) throw new ApiError('NOT_FOUND');
    const { reason } = parseBody(ReasonRequest, body);
    return this.users.act(await this.sessions.require(req), id(userId), a, reason);
  }
}
