import { Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { DevMailbox } from '@pos/auth';
import { findRepoRoot, requireEnv } from '@pos/config';
import { join } from 'node:path';
import pg from 'pg';
import { ApiModule } from './api.module';
import { DB_HEALTH, PgDbHealth, type DbHealth } from './health/db-health';
import { HealthController } from './health/health.controller';
import { DEFAULT_API_CONFIG } from './infra/tokens';

const pool = new pg.Pool({ connectionString: requireEnv('DATABASE_URL'), max: 10 });

@Module({
  imports: [
    ApiModule.register({
      pool,
      clock: () => new Date(),
      // DEC-095: no email service yet; emails become files in data/mailbox.
      mailer: new DevMailbox(join(findRepoRoot(), 'data', 'mailbox')),
      config: {
        ...DEFAULT_API_CONFIG,
        backofficeUrl: process.env.BACKOFFICE_URL ?? DEFAULT_API_CONFIG.backofficeUrl,
        secureCookies: process.env.SECURE_COOKIES === 'true',
      },
    }),
  ],
  controllers: [HealthController],
  providers: [{ provide: DB_HEALTH, useFactory: () => new PgDbHealth(requireEnv('DATABASE_URL')) }],
})
export class AppModule implements OnApplicationShutdown {
  constructor(@Inject(DB_HEALTH) private readonly db: DbHealth) {}

  async onApplicationShutdown(): Promise<void> {
    await this.db.close();
    await pool.end();
  }
}
