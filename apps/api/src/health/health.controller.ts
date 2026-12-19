import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { DB_HEALTH, type DbHealth } from './db-health';

export type HealthBody = {
  status: 'ok' | 'degraded';
  service: 'cloud-api';
  database: 'up' | 'down';
};

@Controller('health')
export class HealthController {
  constructor(@Inject(DB_HEALTH) private readonly db: DbHealth) {}

  @Get()
  async get(): Promise<HealthBody> {
    const up = await this.db.check();
    const body: HealthBody = {
      status: up ? 'ok' : 'degraded',
      service: 'cloud-api',
      database: up ? 'up' : 'down',
    };
    if (!up) throw new ServiceUnavailableException(body);
    return body;
  }
}
