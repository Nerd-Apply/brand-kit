# packages/db

Postgres. The only place that writes a query.

**`src/` holds the shared database door**, the same in every Nerd Apply repo. It is kept in
nerdapply-shared `repo-kit/files/packages/db/src/`, and the daily sweep keeps these files identical
by pull request. Never edit them here. Change them in nerdapply-shared, with a test.

| File | What it does |
|---|---|
| `src/client.ts` | `createDb({ schema })` and `createPool()`: the one way to open the database, from `DATABASE_URL`. |
| `src/url.ts` | `DATABASE_URL` and `TEST_DATABASE_URL`, never guessed. TLS decided once: RDS verified against its CA, loopback plain, anything else verified. |
| `src/rds-ca.ts` | The RDS us-east-1 root certificates. |
| `src/orm.ts` | drizzle-orm, re-exported so every package uses one copy. |
| `src/migrate.ts` | `runMigrations(url)`: applies `migrations/` under an advisory lock. |
| `src/testing.ts` | `createTestDatabase({ schema })`: a fresh database per test file, cloned from a migrated template on `TEST_DATABASE_URL`, dropped after. Never on RDS. |

**This repo's own:** `package.json` (your package name; the pipeline's is `@pipeline/db`) and
`src/repo/`, one module per table. Every query lives in `src/repo/`.

**Not here:** tables and migrations. They live in NerdApply_Infra_AWS under `db/<name>/`, the
product database and the internal database both. `codebase/ci/aws.mjs` fails CI if this repo
owns them.

The shared files reach the kernel by relative path (`../../kernel/src/env.ts`), because package
names differ per repo and these files must be the same in every one.
