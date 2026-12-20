import pg from 'pg';
import { loadLocalEnv, requireEnv } from '@pos/config';
import { seed } from './seed';

loadLocalEnv();
const client = new pg.Client({ connectionString: requireEnv('DATABASE_ADMIN_URL') });
await client.connect();
try {
  const r = await seed(client);
  console.info(
    r.createdNow
      ? `Seeded ${r.tenants} tenants and ${r.users} users (Demo QSR · Nugegoda, and a second tenant for isolation checks)`
      : 'Sample data already present (demo sign-in values filled in where missing)',
  );
} finally {
  await client.end();
}
