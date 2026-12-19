import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Module } from '@nestjs/common';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../create-app';
import { DB_HEALTH, type DbHealth } from './db-health';
import { HealthController } from './health.controller';

function fakeDb(up: boolean): DbHealth {
  return { check: async () => up, close: async () => undefined };
}

async function start(db: DbHealth): Promise<{ app: INestApplication; url: string }> {
  @Module({ controllers: [HealthController], providers: [{ provide: DB_HEALTH, useValue: db }] })
  class TestModule {}
  const app = await createApp(TestModule);
  await app.listen(0, '127.0.0.1');
  return { app, url: `${await app.getUrl()}/v1/health` };
}

describe('GET /v1/health', () => {
  let app: INestApplication | undefined;
  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('reports ok when the database answers', async () => {
    const started = await start(fakeDb(true));
    app = started.app;
    const res = await fetch(started.url.replace('[::1]', '127.0.0.1'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok', service: 'cloud-api', database: 'up' });
  });

  it('returns 503 degraded when the database is down', async () => {
    const started = await start(fakeDb(false));
    app = started.app;
    const res = await fetch(started.url.replace('[::1]', '127.0.0.1'));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ status: 'degraded', database: 'down' });
  });
});
