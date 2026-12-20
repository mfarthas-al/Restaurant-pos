# Restaurant POS and management platform

Commercial restaurant POS for Sri Lanka: branch hub (offline-first), POS till, kitchen screens and a cloud back office.

> **Licence:** Copyright (c) 2026 Humaiz Affath. All rights reserved. The code is visible for reference but not licensed for reuse. See [LICENSE](LICENSE).

- Planning and design: [`docs/README.md`](docs/README.md) (decisions in `docs/13-decision-log.md`)
- Progress and current milestone: [`PROJECT_STATUS.md`](PROJECT_STATUS.md)
- Milestones and working agreement: [`docs/22-implementation-milestones.md`](docs/22-implementation-milestones.md)

## Requirements

- Node.js 22 or later (`.nvmrc`), pnpm 9 (`corepack enable` installs the pinned version)
- Docker Desktop (for the local Postgres)

## First-time setup

```powershell
corepack enable
pnpm install
pnpm run bootstrap
```

`bootstrap` creates `.env` from `.env.example`, starts the local Postgres in Docker (port 54320), then runs the migrations and the seed. It is safe to run again.

## Everyday commands

| Command                             | What it does                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| `pnpm install`                      | Install dependencies                                                           |
| `pnpm run ci`                       | Everything CI runs: lint, format check, type check, all tests                  |
| `pnpm test`                         | All tests                                                                      |
| `pnpm typecheck`                    | Type check every package                                                       |
| `pnpm format`                       | Format the code                                                                |
| `pnpm run api:dev`                  | Cloud API on http://127.0.0.1:3000/v1/health                                   |
| `pnpm run hub:dev`                  | Branch hub (dev mode) on http://127.0.0.1:8080/v1/health                       |
| `pnpm run db:up` / `db:down`        | Start or stop the local Postgres                                               |
| `pnpm run db:reset`                 | Delete the local database and start it empty                                   |
| `pnpm run db:migrate` / `db:status` | Apply migrations / show which are applied                                      |
| `pnpm run db:seed`                  | Load the sample data (Demo QSR · Nugegoda and a second tenant); safe to repeat |
| `pnpm run db:isolation-check`       | Show what the application role can see per tenant (M1 manual check)            |

Note: use `pnpm run ci`, not `pnpm ci` (pnpm reserves `ci` as a built-in command).

## Layout

```
apps/       runnable applications (cloud API, branch hub; later POS, kitchen, back office)
packages/   shared libraries (contracts, domain, db; later ui, printing, i18n)
tooling/    repository checks
docs/       planning, design and decision documents
```

## Development stand-ins (DEC-095)

There is no client yet, so outside services are replaced by local stand-ins: emails (sign-in codes, password reset links) are written as text files to `data/mailbox/`, and printing goes to the virtual printer (from M3). Nothing leaves the PC.

## Secrets

Nothing secret is ever committed. `.env` is ignored by git; `.env.example` holds only local-development values, marked as such. Every pull request runs a gitleaks scan of the full history (`pnpm run secrets:scan` runs the same scan locally; needs Docker).

## Working agreement

One branch per task (`m<milestone>/t<n>-<name>`), each with its own tests, merged into `main` only when `pnpm run ci` passes. See doc 22 §1.1.
