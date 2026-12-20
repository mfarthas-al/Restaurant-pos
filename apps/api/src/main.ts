import { intEnv, loadLocalEnv, requireEnv } from '@pos/config';
import { assertSafeAppRole } from '@pos/db';
import { createApp } from './create-app';

loadLocalEnv();
// Never serve requests through a database role that row-level security does not apply to.
await assertSafeAppRole(requireEnv('DATABASE_URL'));
// Loaded after .env: the module opens the database pool when it loads.
const { AppModule } = await import('./app.module');
const port = intEnv('API_PORT', 3000);
const app = await createApp(AppModule);
await app.listen(port, '127.0.0.1');
console.info(`Cloud API listening on http://127.0.0.1:${port}/v1/health`);
