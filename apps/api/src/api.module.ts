import { Module, type DynamicModule, type Provider } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import type { Mailer } from '@pos/auth';
import type pg from 'pg';
import { ApprovalsController } from './approvals/approvals.controller';
import { ApprovalsService } from './approvals/approvals.service';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { Sessions } from './auth/sessions';
import { LoginThrottle } from './auth/throttle';
import { ProblemFilter } from './infra/errors';
import { UsersController } from './users/users.controller';
import { UsersService } from './users/users.service';
import { API_CONFIG, CLOCK, DB, MAILER, type ApiConfig, type Clock } from './infra/tokens';

export type ApiDeps = { pool: pg.Pool; clock: Clock; mailer: Mailer; config: ApiConfig };

/** Everything except health, built from explicit dependencies (real ones in main.ts, test ones in tests). */
@Module({})
export class ApiModule {
  static register(deps: ApiDeps): DynamicModule {
    const providers: Provider[] = [
      { provide: DB, useValue: deps.pool },
      { provide: CLOCK, useValue: deps.clock },
      { provide: MAILER, useValue: deps.mailer },
      { provide: API_CONFIG, useValue: deps.config },
      Sessions,
      LoginThrottle,
      AuthService,
      UsersService,
      ApprovalsService,
    ];
    return {
      module: ApiModule,
      controllers: [AuthController, UsersController, ApprovalsController],
      providers: [...providers, { provide: APP_FILTER, useClass: ProblemFilter }],
      exports: providers,
    };
  }
}
