import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

/** All cloud endpoints live under /v1 (doc 09). */
export async function createApp(rootModule: unknown): Promise<INestApplication> {
  const app = await NestFactory.create(rootModule as never, { logger: ['error', 'warn'] });
  app.setGlobalPrefix('v1');
  app.enableShutdownHooks();
  return app;
}
