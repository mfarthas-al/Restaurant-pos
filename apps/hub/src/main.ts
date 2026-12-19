import { findRepoRoot, intEnv, loadLocalEnv } from '@pos/config';
import { resolve } from 'node:path';
import { openHubDb } from './db';
import { createHubServer } from './server';

loadLocalEnv();
const root = findRepoRoot();
const dataDir = resolve(root, process.env.HUB_DATA_DIR ?? './data/hub');
const port = intEnv('HUB_PORT', 8080);
const db = openHubDb(dataDir);
const server = createHubServer(db);
server.listen(port, '127.0.0.1', () => {
  console.info(`Branch hub (dev mode) on http://127.0.0.1:${port}/v1/health, data in ${dataDir}`);
});
const stop = () =>
  server.close(() => {
    db.close();
    process.exit(0);
  });
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
