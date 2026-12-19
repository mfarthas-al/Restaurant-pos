// One-command local setup (doc 22 M1): env file, local Postgres, migrations, seed.
// Safe to run again: each step skips what is already done.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit' });
const step = (msg) => console.info(`\n== ${msg}`);

const [major] = process.versions.node.split('.').map(Number);
if (major < 22) {
  console.error(`Node.js 22 or later is required (found ${process.versions.node}).`);
  process.exit(1);
}

step('Environment file');
if (existsSync(join(root, '.env'))) console.info('.env already exists, left as it is');
else {
  copyFileSync(join(root, '.env.example'), join(root, '.env'));
  console.info('created .env from .env.example');
}

step('Local Postgres (Docker)');
try {
  execSync('docker info', { stdio: 'ignore' });
} catch {
  console.error('Docker is not running. Start Docker Desktop and run this again.');
  process.exit(1);
}
run('docker compose up -d --wait postgres');

const scripts = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts ?? {};
for (const name of ['db:migrate', 'db:seed']) {
  if (scripts[name]) {
    step(name);
    run(`pnpm run ${name}`);
  }
}

console.info('\nReady. Try: pnpm run api:dev   and   pnpm run hub:dev');
