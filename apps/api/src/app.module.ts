import { Module, type OnApplicationShutdown } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { requireEnv } from '@pos/config';
import { DB_HEALTH, PgDbHealth, type DbHealth } from './health/db-health';
import { HealthController } from './health/health.controller';

@Module({
  controllers: [HealthController],
  providers: [{ provide: DB_HEALTH, useFactory: () => new PgDbHealth(requireEnv('DATABASE_URL')) }],
})
export class AppModule implements OnApplicationShutdown {
  constructor(@Inject(DB_HEALTH) private readonly db: DbHealth) {}

  async onApplicationShutdown(): Promise<void> {
    await this.db.close();
  }
}
