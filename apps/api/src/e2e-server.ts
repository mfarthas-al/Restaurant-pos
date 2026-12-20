import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { DevMailbox } from '@pos/auth';
import { findRepoRoot, intEnv, loadLocalEnv } from '@pos/config';
import { seed } from '@pos/db/seed';
import { createTestDatabase } from '@pos/db/testing';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { ApiModule } from './api.module';
import { createApp } from './create-app';
import { DEFAULT_API_CONFIG } from './infra/tokens';

/**
 * API for the Playwright end-to-end tests: a fresh database `pos_e2e` with the sample data, and
 * emails written to data/e2e-mailbox. Never touches the development database.
 */
loadLocalEnv();
const port = intEnv('E2E_API_PORT', 3100);
const db = await createTestDatabase({ name: 'pos_e2e' });
const c = await db.admin.connect();
try {
  await seed(c);
} finally {
  c.release();
}
const mailDir = join(findRepoRoot(), 'data', 'e2e-mailbox');
rmSync(mailDir, { recursive: true, force: true });

@Module({
  imports: [
    ApiModule.register({
      pool: db.app,
      clock: () => new Date(),
      mailer: new DevMailbox(mailDir),
      config: {
        ...DEFAULT_API_CONFIG,
        backofficeUrl: `http://127.0.0.1:${intEnv('E2E_BACKOFFICE_PORT', 5174)}`,
      },
    }),
  ],
})
class E2eModule {}

const app = await createApp(E2eModule);
await app.listen(port, '127.0.0.1');
console.info(`E2E API ready on http://127.0.0.1:${port}/v1 (database pos_e2e)`);
