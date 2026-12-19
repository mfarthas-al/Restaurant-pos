import { intEnv, loadLocalEnv } from '@pos/config';
import { AppModule } from './app.module';
import { createApp } from './create-app';

loadLocalEnv();
const port = intEnv('API_PORT', 3000);
const app = await createApp(AppModule);
await app.listen(port, '127.0.0.1');
console.info(`Cloud API listening on http://127.0.0.1:${port}/v1/health`);
