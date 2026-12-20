# Project status

Restaurant POS and management platform for Sri Lanka · Last updated **2026-12-21** · Updated by: build sessions

> **Update rule.** This file is updated at every approved milestone (doc 22 §1) and at every phase approval. Each update changes "Now", the milestone table, the counts and the open items, and adds one line to the history at the bottom. Doc 13 stays authoritative for decisions; this file only points to them.

## Now
| | |
|---|---|
| **Phase** | 3 · Build R1: **M2 · Sign-in, roles and approvals: built, waiting for your manual check** (M1 approved 2026-12-21) |
| **Waiting on** | Product owner: the M2 manual check below, then approval |
| **Next** | After approval: the M3 task list (branch hub, sync, pairing, printing) |
| **Repository** | https://github.com/mfarthas-al/Restaurant-pos (public; code visible for reference, not licensed for reuse: see LICENSE) |
| **CI** | GitHub Actions on every pull request and push: secret scan (gitleaks, full history) + lint, types, tests + end-to-end (Playwright, back office) |
| **Working agreement** | Doc 22 §1.1 (DEC-094): task list per milestone, one branch and PR per task with its own tests, no merge without CI green, test-first for money/pricing/line-state/sync, screenshots in each report, the product owner marks milestones done |

## Phases
| Phase | Status | Reference |
|---|---|---|
| 1 · Research and planning | Approved | docs 01–12 |
| 1b · Decision and scope review | Approved | docs 13, 14 |
| 2 · UI/UX design | Complete; all groups approved | doc 10, canvases below |
| 2b · Design-to-development package | Approved (DEC-092–095) | docs 16–22, this file |
| 3–5 · Build R1 and pilot | **In progress** (M1) | doc 22 milestones M1–M14 |
| 6 · R2 back office and accounting | Not started | doc 11, doc 14 |
| 7 · R3 commercial | Not started | doc 11, doc 14 |

## Approved designs
| Group | Boards | Status | Decisions | Canvas |
|---|---|---|---|---|
| 1 · Cashier POS | 22 | Approved | DEC-056–064, 091 | https://claude.ai/artifact/Avk2WXETwNr1zSqMQo3YEJ |
| 2 · Kitchen | 15 | Approved (rev 2) | DEC-065–073 | https://claude.ai/artifact/GUkgCGd5azLw6frNRu5oni |
| 3 · Restaurant operations | 12 | Approved (rev 2) | DEC-074–084 | https://claude.ai/artifact/TFnXbxP9rPc9Tg3jtna2LV |
| 4 · Back office | 11 + sidebar | Approved with fixes | DEC-085–091 | https://claude.ai/artifact/BU7aeVDGHZBhdDgWavqUgk |

Six R1 screens are not drawn and get a one-page wireframe in the milestone that needs them (doc 16 §4): manager menu, devices, sign-in, riders and zones, discount presets, money settings.

## Build milestones (doc 22)
| M | Name | Status | Tests | Approved on |
|---|---|---|---|---|
| M1 | Repo and foundations | **Approved** | 115 passing (local and GitHub Actions) | 2026-12-21 |
| M2 | Sign-in, roles and approvals | **Built; waiting for your manual check** | 226 unit and integration + 10 end-to-end (local and GitHub Actions) | — |
| M3 | Branch hub, sync, pairing, printing (walking skeleton) | Not started | — | — |
| M4 | Menu, prices and pricing engine | Not started | — | — |
| M5 | Counter orders, payments, discounts | Not started | — | — |
| M6 | Kitchen screens | Not started | — | — |
| M7 | Shift close and manager menu | Not started | — | — |
| M8 | Dine-in, table check, split bill | Not started | — | — |
| M9 | Pickups and phone orders | Not started | — | — |
| M10 | Delivery, riders, platform orders | Not started | — | — |
| M11 | Day close and backups | Not started | — | — |
| M12 | Back office reports and admin | Not started | — | — |
| M13 | Offline, recovery drills, release readiness (R1 gate) | Not started | — | — |
| M14 | Pilot | Not started | — | — |

## Decisions
- DEC-001 to DEC-095: decided (see doc 13 for status of each; most Approved, some Verify or Deferred).
- Latest: DEC-092 package approved; DEC-093 single-manager carry-over; DEC-094 build working agreement; DEC-095 nothing bought or hosted until there is a client.

## Open items
**External verifications** (doc 13 §C), with the milestone they block:
| ID | What | Who | Blocks |
|---|---|---|---|
| V-1 | VAT rate, registration rules, rounding | Tax adviser | Before M14 (M4 uses example config) |
| V-2 | Tax invoice specification | Tax adviser | R2 (formal tax invoice gated) |
| V-3 | SSCL base for restaurants | Tax adviser | Before M14 |
| V-4 | Service charge treatment | Accountant / legal | Before M14 |
| V-5, V-6 | Revenue recognition, fiscal year, retention | Accountant | R2 |
| V-7 | PDPA obligations | Legal | Before M14 (customer data) |
| V-8 | QuickBooks API details | Intuit sandbox | R3 |
| V-9 | PickMe / Uber Eats API access | Vendors | Future (R1 enters orders by hand) |
| V-10 | LAN certificates for PWAs | Technical PoC | R2 waiter and rider apps |
| V-11 | Cloud region and data residency | Business | Before M14 (M1–M13 run locally, DEC-095) |
| V-12 | Meal price allocation | Accountant | Before M14 (M4 builds DEC-061 as proposed, DEC-095) |
| V-13 | Sinhala and Tamil wording on the customer screen | Native speakers | Before M14 |
| V-14 | Recovering rider shortages from pay | Employment law / HR | Before M14 (policy only; system records) |
| V-15 | VAT/SSCL on platform-funded promotions | Tax adviser | Before M14 |

**Settings to confirm:** every example value in doc 15 (S-01 to S-83) must be confirmed by the product owner before M14. None confirmed yet.

**No client yet (DEC-095):** nothing is bought or hosted until there is one.
- **Printing:** development and demos use the virtual printer (80 mm PDF/PNG files, drawer kick logged) behind one printer interface. Printer model, UPS and backup medium are chosen with the client, before M13; real-printer tests are in M13/M14.
- **Hosting:** everything runs on the development PC (Docker Postgres, hub, back office on localhost). Cloud region (V-11) before M14.
- **Accountant and tax items** (V-1, V-3, V-4, V-12, V-15): before M14.

**Blockers now:** none. **Blockers before M13:** a client, and with them the printer model, UPS and backup medium. **Blockers before M14:** cloud region, accountant and tax answers, confirmed doc 15 settings, V-7, V-13, V-14.

**Single-manager carry-over (DEC-093):** when no second manager is on duty, a manager may carry an item over alone; it is flagged, the owner is notified, and it stays on Needs attention until reviewed (built in M11).

## M2 · Sign-in, roles and approvals: task list
Goal (doc 22): back-office sign-in (B-12), users and roles API with the DEC-087 limits, PIN hashing and lockout, approvals where the approver must be a different person (DEC-091, single-manager carry-over DEC-093), every approval and refusal audited, the B-08 Users screen. Each task is a GitHub pull request; it is merged only when CI (secret scan, lint, types, tests) passes on GitHub. Pull requests: https://github.com/mfarthas-al/Restaurant-pos/pulls?q=is%3Apr

| Task | Delivers | Branch | Status | Tests |
|---|---|---|---|---|
| T1 | Auth building blocks: Argon2id for passwords and PINs, PIN rules (4–6 digits), lockout after the S-10 number of tries, one-time codes (hashed, 10 min, single use), **dev mailbox** (emails written to local files, like the virtual printer, DEC-095); migration 0002: sessions, one-time codes, approvals (requester ≠ approver CHECK), account recovery, last-owner protection | `m2/t1-auth-core` | Merged (#2) | auth 12, db +13 (0002 rules) |
| T2 | Domain rules (test-first): who may manage whom (DEC-087), approval decisions (DEC-091 different person, approver rights and limits, DEC-093 single-manager carry-over) | `m2/t2-domain-rules` | Merged (#3) | domain +27 (tests written first) |
| T3 | Sign-in API: email + password, owners also enter a one-time code; sessions (http-only cookie, idle and absolute expiry); sign-out; password reset by email link; sole-owner PIN reset after re-authentication; `/v1/me`; auth and permission guards running every request in its tenant/branch RLS scope; demo sign-in details in the seed (local only) | `m2/t3-signin-api` | Merged (#4) | api +14 (sign-in flows), db +3 (demo values, settings) |
| T4 | Users and roles API: list, create, reset PIN, unlock, deactivate, reactivate, change role, role matrix; DEC-087 limits and last-owner rule enforced; every change and refusal audited | `m2/t4-users-api` | Merged (#5) | api +13 (incl. the B-08 manual check, automated) |
| T5 | Approvals API: `POST /v1/auth/override` → single-use token for one action on one target, valid 60 s; refusals (`APPROVER_IS_REQUESTER`, `APPROVER_NO_PERMISSION`, `APPROVER_OVER_LIMIT`) audited; approval records | `m2/t5-approvals-api` | Merged (#6) | api +7 |
| T6 | Doc 20 matrix as API tests: every action × role (allowed / needs another person / refused), the requester's own PIN refused for every approval action | `m2/t6-matrix-tests` | Merged (#7) | api +8 (every grant × role; 14 approval actions × 3 requester roles × 4 approver roles; own PIN refused for all) |
| T7 | Back office web app (`apps/backoffice`: React, Vite, TanStack Router, back-office tokens from doc 17): B-12 sign-in, owner code, password reset, app shell with the G4 sidebar; Playwright set-up | `m2/t7-backoffice-signin` | Merged (#8) | backoffice 4 unit + 4 end-to-end (Playwright) |
| T8 | B-08 Users screen: list, detail panel, reset PIN, unlock, deactivate, role change with the B-08 messages, roles tab; Playwright tests and screenshots next to board B-08 | `m2/t8-users-screen` | Pull request (#9) | backoffice +3 unit (roles summary from doc 20 and doc 15), +6 end-to-end (the M2 manual check on B-08); api +1 (real entry point starts from .env) |

Note: the hub-side approval sheet (P-14) uses the same domain rules from T2; its hub endpoint is built in M3/M5, when the hub has users and the till exists.

## M2 report (for approval)
**Tests:** 226 unit and integration tests + 10 end-to-end, all passing locally (`pnpm run ci`, `pnpm run e2e`) and on GitHub Actions for every pull request.

| Package | Tests | What they cover |
|---|---|---|
| `@pos/api` | 45 | sign-in, owner code, sessions, password reset, re-authentication; users and roles (DEC-087 limits, last owner); approvals (DEC-091, single use, 60 s); doc 20 matrix for every permission × role and 14 approval actions; the real entry point |
| `@pos/db` | 55 | migrations 0001–0002, RLS isolation (incl. the app role can't bypass it), auth tables and rules, seed and settings |
| `@pos/domain` | 48 | who may manage whom, approval decisions, recovery path (written first) |
| `@pos/tooling` | 29 | workspace rules, docs 18/20 kept in step with the code |
| `@pos/contracts` | 23 | ids, errors, schemas |
| `@pos/auth` | 12 | Argon2id, PIN rules, lockout, one-time codes, dev mailbox |
| `@pos/backoffice` | 7 unit + 10 end-to-end | API client; roles summary; B-12 sign-in, owner code, password reset, sign-out; the B-08 manual check |
| `@pos/config`, `@pos/hub` | 4, 3 | settings loading; hub health |

**Screenshots** (`docs/screenshots/m2/`, made by the Playwright tests on a fresh seeded database):
- Board B-08 next to the built screen, in `compare/`: (1) list with Sanduni's locked PIN, (2) after "Unlock and reset PIN", (3) Dilan: "Above what you can manage.", (4) Kumari herself: "This is you.", (5) Roles and limits.
- More B-08: new user, owner reset confirmation, owner view after deactivate → reactivate.
- B-12: sign-in, wrong password, owner code, reset link sent, choose a new password, signed-in shell.

**Not done, or done differently**
- **No staff numbers.** Board B-08 shows "staff no. 034"; the data model has no staff number, so the detail line shows role, branch and email.
- **Recent history shows back-office events only.** The board's "PIN locked after 5 wrong tries on Till 2" lines come from the till; they appear when the hub sends audit events (M3/M5).
- **Sidebar hub box** says "Branch hub not paired yet" instead of "Branch hub online" (no hub until M3).
- **User selection and the Roles tab are not in the address.** Doc 18 lists `/users/:userId` and `/users/roles`; they are panels on `/users` for now. Sign-in routes follow doc 18 (`/signin`, `/signin/reset`, `/signin/recover`, plus `/signin/code` for the owner code).
- **Shift managers land on a welcome page** (`/welcome`) until reports exist (M12).
- **Reactivate asks for a new PIN** (board: "reactivated · must choose a new PIN"); the API now clears the PIN on reactivate.
- **Bug found and fixed:** `pnpm run api:dev` failed with "Missing environment variable DATABASE_URL" because the app module read settings before `.env` was loaded (from T3). Tests used their own setup, so they missed it. Fixed, and a test now starts the real entry point with settings only in `.env`.
- **Emails are files** (DEC-095): `data/mailbox/` for development, `data/e2e-mailbox/` for the end-to-end tests.
- The hub-side approval sheet (P-14) comes in M3/M5 with the till; it uses the same rules (T2).

### M2 manual check (doc 22)
In PowerShell, in this folder, with Docker Desktop running. Demo password for every back-office user: `demo-only-password` (local only).
1. `pnpm install`, then `pnpm run bootstrap`: ends with "Ready" (adds the demo sign-in values to your existing database).
2. In one terminal `pnpm run api:dev`; in a second terminal `pnpm run backoffice:dev`. Open http://127.0.0.1:5173.
3. Sign in as **kumari@demo.pos.local**. You land on Users and roles, with Sanduni W. selected: "PIN locked after 5 wrong tries".
4. Click **Unlock and reset PIN**: Sanduni shows "Choosing new PIN", and Recent shows "PIN reset by Kumari P.".
5. Click **Dilan F.**: "Above what you can manage." and no buttons. Click **Kumari P.**: "This is you." and no buttons.
6. Click **Nimal P.**, then **Shift manager**: his role changes. "Branch manager" and "Owner" are greyed out (hover: "Only an owner can give this role").
7. Open **Roles and limits** and compare with board B-08 (the limits come from branch settings).
8. **Sign out**, then sign in as **dilan@demo.pos.local**. Get the six-digit code from the newest file in `data/mailbox/` (its name contains dilan) and enter it.
9. Click **Kumari P.**, then **Reset PIN** → **Reset PIN** in the dialog: Kumari shows "Choosing new PIN".
10. Optional: `pnpm run e2e` runs all of this automatically on a separate database and rewrites the screenshots.
11. Stop the two servers with Ctrl+C.

To start again from the seeded states: `pnpm run db:reset`, then `pnpm run bootstrap` (this deletes the local database).

## M1 · Repo and foundations: task list
Goal (doc 22): monorepo, CI, local environment, contracts and domain packages, first database migrations with RLS from migration 1, tenant and branch isolation harness, seed data. M1 has no user-facing screens, so its report has no board screenshots (Playwright is added in M2 with the first screen, B-12 sign-in).

| Task | Delivers | Branch | Status | Tests |
|---|---|---|---|---|
| T1 | Repository: git, pnpm workspaces + Turborepo, strict TypeScript, ESLint + Prettier, Vitest, `pnpm run ci` script, GitHub Actions workflow, setup README | `m1/t1-repo-scaffold` | Merged | 5 repo-convention tests |
| T2 | Local environment: Docker Postgres 17, `.env.example`, `pnpm setup`, `pnpm db:up/down/reset`; `apps/api` (NestJS) and `apps/hub` (dev mode, SQLite WAL) skeletons with health endpoints | `m1/t2-local-env` | Merged | 9 (config 4, API health 2, hub 3) |
| T3 | `packages/domain` money (test-first): integer minor units, LKR formatting, rounding modes, rates, proportional split with a named remainder line | `m1/t3-domain-money` | Merged | 21 money tests (written first) |
| T4 | `packages/contracts`: UUIDv7 IDs, role levels and permission codes from doc 20, problem+json errors, base Zod schemas | `m1/t4-contracts` | Merged | 22 (IDs 5, permissions 8 incl. docs-vs-code check, errors 3, schemas 5, roles 1) |
| T5 | `packages/db`: SQL migration runner (up/down, checksums, one transaction per migration); migration 0001 tenancy, identity, roles with levels, audit log (append-only), config versions (immutable) **with RLS enabled and forced on every tenant table from this first migration**; Drizzle schema with a drift test | `m1/t5-db-schema` | Merged | 12 (runner 5, foundation rules 5, drift 2) |
| T6 | Application connection (pos_app: no superuser, no RLS bypass), tenant and branch scope helper, isolation suite that proves RLS on every tenant table automatically | `m1/t6-rls-isolation` | Merged | 16 isolation tests (discovers every tenant table; fails if one lacks RLS or a fixture) |
| T7 | Seed: sample tenant (Nugegoda branch, Group 1–4 staff and roles, settings version with doc 15 example values) plus a second tenant for isolation; `pnpm db:seed` | `m1/t7-seed` | Merged | 8 (seed 7 incl. per-tenant visibility, register vs doc 15 1) |

Pull requests: this repository has no GitHub remote yet, so each task is a local branch merged into `main` with a merge commit after `pnpm run ci` passes (doc 22 §1.1 item 2). The GitHub Actions workflow is in the repository and runs the same steps once a remote is added.

### M1 approval (2026-12-21)
- **Manual check** run by the product owner: bootstrap ends with "Ready"; `pnpm run ci` 111 passed; the isolation check as `pos_app` gives the three expected results.
- **Before going public:** `.env` and other local/secret files are ignored; gitleaks scanned the full history and found **no secrets** (one finding, an example `Idempotency-Key` value in doc 09, was reviewed and recorded in `.gitleaksignore` as a false positive); the secret scan now runs in CI on every pull request; `.env.example` holds only local-development values marked as such; the dev database is bound to 127.0.0.1. LICENSE added.
- **Database role (doc 21 §0):** the API and the isolation tests connect as `pos_app`: not a superuser, no BYPASSRLS, owns no tables, member of no other role. The API refuses to start with any other kind of role. Every tenant table has RLS enabled and FORCED. New tests fail if the app role could bypass RLS (role check, ownership, `row_security = off`, disable/no-force RLS, drop policy, `SET ROLE`, create a BYPASSRLS role). The hub does not connect to Postgres (SQLite, DEC-006).
- **Found by `pnpm turbo run test --force`:** a date-dependent test in the UUIDv7 generator passed on 20 Dec and failed on 21 Dec; the normal run had replayed a cached result. Fixed (each generator has its own clock state), and `pnpm run ci` now always re-runs the tests.
- **Tests now: 115** (db 39, tooling 23, contracts 23, domain 21, config 4, hub 3, api 2).
- **GitHub Actions on `main`: green on the first run** (https://github.com/mfarthas-al/Restaurant-pos/actions/runs/50668662626). No difference from the local run caused a failure; GitHub uses Node 22 and Postgres on port 5432, locally Node 24 and port 54320.

### M1 report (2026-12-20)
**Built:** all seven tasks above, each on its own branch, merged into `main` only after `pnpm run ci` passed.

**Tests: 111 passing** (`pnpm run ci`: lint, format check, type check, tests)
| Package | Tests | What they prove |
|---|---|---|
| `@pos/db` | 36 | migrations up/down/up, checksum guard, failed migration rolls back fully, append-only audit log and immutable config versions, role levels, no cross-tenant references, Drizzle matches the database, **RLS isolation suite (16)**, seed (8) |
| `@pos/tooling` | 23 | every package follows the workspace conventions |
| `@pos/contracts` | 22 | UUIDv7 order and format, doc 20 grant matrix rules, docs 18/20 and code agree on permission codes, problem+json |
| `@pos/domain` | 21 | money (written first): LKR format/parse, rounding modes, exact rates, DEC-061 meal split (973.08 / 380.77 / 296.15), equal split |
| `@pos/config` | 4 | .env loading |
| `@pos/hub` | 3 | SQLite WAL + full sync, data kept across restart, health endpoint |
| `@pos/api` | 2 | health endpoint up and degraded |

**Clean setup:** fresh clone → install → bootstrap → CI green in 25 s on this PC (Postgres image and package cache already present; a new PC adds a few minutes of downloads). Target was under 30 minutes.

**Screenshots:** none. M1 has no user screens; Playwright arrives in M2 with B-12 sign-in.

**Not done, or done differently**
- **No GitHub remote yet**, so there are no pull requests on GitHub. Each task is a local branch merged with a merge commit after `pnpm run ci` passed (doc 22 §1.1 item 2). The GitHub Actions workflow is committed but has **not run on GitHub yet**. When you add a remote, push `main` and the `m1/*` branches.
- **Test databases:** each test file creates a throwaway database on the local Docker Postgres (CI uses a Postgres service) instead of Testcontainers (doc 04). Same isolation, faster, one less moving part.
- **RLS is in migration 0001** (T5) rather than a later migration, so no table ever exists without it; T6 delivered the restricted app connection, scope helper and isolation suite.
- **Hub HTTP** is a plain Node server for the dev-mode health check; the hub framework is chosen in M3 with the real hub API.
- **better-sqlite3**'s install script is skipped: the package ships a ready Windows binary, so no C++ compiler is needed.
- **TypeScript 6.0** is pinned: the lint tooling does not support TypeScript 7 yet.
- **Sample users have no PINs or passwords** yet; those come with sign-in in M2.
- **Doc fixes found while building:** doc 18 named a permission `drawer.move` that doc 20 does not have (now paid-out / safe drop / pay-in); doc 20 `kds.*` is now `kds.use`. A test now keeps docs 18 and 20 in step with the code.
- `pnpm ci` is a reserved pnpm command, so the CI script is `pnpm run ci`.
- `docs.zip` in the project folder is left as it was and ignored by git.

### M1 manual check (doc 22)
In PowerShell, in this folder, with Docker Desktop running:
1. `pnpm install`
2. `pnpm run bootstrap`: ends with "Ready" (creates `.env`, starts Postgres on port 54320, migrates, seeds; safe to repeat).
3. `pnpm run ci`: ends without errors; the test lines add up to 111 passed.
4. `pnpm run db:isolation-check`: shows (1) 0 people with no tenant chosen, (2) the seven Demo QSR staff and 0 rows from the other tenant, (3) only "Other Owner" for the other tenant.
5. Optional: `pnpm run api:dev` and open http://127.0.0.1:3000/v1/health (`"database":"up"`); `pnpm run hub:dev` and open http://127.0.0.1:8080/v1/health (`"journalMode":"wal"`). Stop each with Ctrl+C.
6. Optional: `git log --oneline --graph` shows one branch per task merged into `main`.

## Where things are
- Planning and design docs: `docs/` (index in `docs/README.md`).
- Design canvases: links above (private to the owner's claude.ai account).
- Code: this folder is the repository (`apps/`, `packages/`, `docs/`), pushed to https://github.com/mfarthas-al/Restaurant-pos; layout per doc 04 §13.

## History
| Date | Change |
|---|---|
| 2026-12-21 | M2 built (T1–T8, pull requests #1–#9 with CI green on GitHub; 226 tests + 10 end-to-end) and presented for approval with screenshots next to board B-08. |
| 2026-12-21 | Repository made public on GitHub after a secret scan; CI green on GitHub; database role confirmed (doc 21 §0). **M1 approved.** |
| 2026-12-20 | M1 built (T1–T7 merged, 111 tests passing) and presented for approval. |
| 2026-12-20 | Package approved (DEC-092) with DEC-093–095. Open items and blockers updated (no client: virtual printer, local hosting, accountant items before M14). M1 task list posted; M1 started. |
| 2026-12-20 | File created. Phase 2 complete (Groups 3 rev 2 and 4 approved; DEC-091 approver rule and DEC-087 role limits added). Design-to-development package docs 16–22 presented for approval. |
