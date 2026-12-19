import pg from 'pg';
import { loadLocalEnv, requireEnv } from '@pos/config';
import { ensureAppRole, migrateDown, migrateUp, migrationStatus } from './migrator';

loadLocalEnv();
const [command = 'up', arg] = process.argv.slice(2);
const client = new pg.Client({ connectionString: requireEnv('DATABASE_ADMIN_URL') });
await client.connect();
try {
  await ensureAppRole(client, requireEnv('POS_APP_DB_PASSWORD'));
  if (command === 'up') {
    const done = await migrateUp(client);
    console.info(done.length ? `Applied: ${done.join(', ')}` : 'Database is up to date');
  } else if (command === 'down') {
    const done = await migrateDown(client, Number(arg ?? 1));
    console.info(done.length ? `Reversed: ${done.join(', ')}` : 'Nothing to reverse');
  } else if (command === 'status') {
    for (const m of await migrationStatus(client)) {
      console.info(`${m.applied ? 'applied' : 'pending'}  ${m.version}_${m.name}`);
    }
  } else {
    console.error(`Unknown command "${command}". Use up, down [steps] or status.`);
    process.exitCode = 1;
  }
} finally {
  await client.end();
}
