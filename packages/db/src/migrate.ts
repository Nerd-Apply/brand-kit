// Managed by nerdapply-shared (repo-kit/files/packages/db/src/migrate.ts). Do not edit it in this
// repo. Change it in nerdapply-shared, and the daily sweep brings the new copy here by pull request.
//
// Applying migrations. drizzle-kit generates the SQL and its journal from packages/db/schema into
// packages/db/migrations. Applying them is ours.
//
// Two migrators racing on one database would both apply the same file, so every run holds a
// Postgres advisory lock for its whole length. A folder with no journal yet means nothing to do,
// not an error, so the tooling works before the first table lands.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { createDb } from "./client.ts";
import { poolConfig } from "./url.ts";

/**
 * packages/db/migrations, found from this file so it works from any working directory. Spelled
 * with dirname, not `new URL("../migrations", import.meta.url)`, because bundlers read that form as
 * an asset to copy and fail the build on a folder.
 */
export const MIGRATIONS_FOLDER = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");

/** Where drizzle records what it applied. Kept at drizzle's defaults so drizzle-kit agrees. */
const MIGRATIONS_SCHEMA = "drizzle";
const MIGRATIONS_TABLE = "__drizzle_migrations";
/** pg_advisory_lock key: the bytes of "nd:mig" read as a number. Any fixed bigint would do. */
const MIGRATE_LOCK_KEY = 0x6e643a6d6967n;

// The folder is read at run time by the release step, never bundled. The turbopackIgnore marks
// keep a Next build that imports packages/db from tracing the whole project through these reads.
export function hasMigrations(folder = MIGRATIONS_FOLDER): boolean {
  return existsSync(/* turbopackIgnore: true */ join(folder, "meta", "_journal.json"));
}

/**
 * A digest of every migration in the folder: the journal plus each .sql file, in name order. Two
 * folders with one digest make the same database, which is what lets tests clone one migrated
 * template instead of migrating per test file.
 */
export function migrationsDigest(folder = MIGRATIONS_FOLDER): string {
  const h = createHash("sha256");
  if (!hasMigrations(folder)) return h.update("no-migrations").digest("hex");
  h.update(readFileSync(/* turbopackIgnore: true */ join(folder, "meta", "_journal.json")));
  for (const f of readdirSync(/* turbopackIgnore: true */ folder).filter((n) => n.endsWith(".sql")).sort()) {
    h.update(`\0${f}\0`);
    h.update(readFileSync(/* turbopackIgnore: true */ join(folder, f)));
  }
  return h.digest("hex");
}

export interface MigrateResult {
  /** Migrations this call applied. */
  applied: number;
  /** Migrations recorded in the database afterwards. */
  total: number;
}

async function countApplied(client: pg.ClientBase): Promise<number> {
  const exists = await client.query<{ ok: boolean }>(`select to_regclass($1) is not null as ok`, [
    `${MIGRATIONS_SCHEMA}.${MIGRATIONS_TABLE}`,
  ]);
  if (!exists.rows[0]?.ok) return 0;
  const r = await client.query<{ n: string }>(`select count(*)::text as n from "${MIGRATIONS_SCHEMA}"."${MIGRATIONS_TABLE}"`);
  return Number(r.rows[0]?.n ?? 0);
}

/** Apply every pending migration in `folder` to the database at `url`. */
export async function runMigrations(url: string, opts: { folder?: string } = {}): Promise<MigrateResult> {
  const folder = opts.folder ?? MIGRATIONS_FOLDER;
  const lock = new pg.Client(poolConfig(url, { application_name: "app-migrate-lock" }));
  await lock.connect();
  try {
    await lock.query("select pg_advisory_lock($1)", [MIGRATE_LOCK_KEY.toString()]);
    const before = await countApplied(lock);
    if (!hasMigrations(folder)) return { applied: 0, total: before };
    const db = createDb({ url, max: 1, applicationName: "app-migrate" });
    try {
      await migrate(db, { migrationsFolder: folder, migrationsSchema: MIGRATIONS_SCHEMA, migrationsTable: MIGRATIONS_TABLE });
    } finally {
      await db.close();
    }
    const total = await countApplied(lock);
    return { applied: total - before, total };
  } finally {
    await lock.query("select pg_advisory_unlock($1)", [MIGRATE_LOCK_KEY.toString()]).catch(() => {});
    await lock.end();
  }
}
