// Managed by nerdapply-shared (repo-kit/files/packages/db/src/testing.ts). Do not edit it in this
// repo. Change it in nerdapply-shared, and the daily sweep brings the new copy here by pull request.
//
// A fresh, migrated database per test file, so tests never share rows and never need cleanup.
//
//   import { createTestDatabase, type TestDatabase } from "<your db package>/testing";
//   let t: TestDatabase<typeof schema>;
//   beforeAll(async () => { t = await createTestDatabase({ schema }); });
//   afterAll(() => t.drop());
//
// How it stays fast. The migrations are applied once into a template database named after their
// digest (nd_tpl_<digest>). Each test database is a clone of it (`CREATE DATABASE ... TEMPLATE`),
// which takes tens of milliseconds however many migrations there are. A changed migration gives a
// new digest and so a new template, so nothing stale is reused.
//
// A test database is named nd_test_<unix seconds>_<random>. Any a crashed run left behind are
// dropped by a later call once they are two hours old.
//
// The kernel is imported by relative path because package names differ per repo (see url.ts).
import { randomBytes } from "node:crypto";
import pg from "pg";
import { envFlag } from "../../kernel/src/env.ts";
import { createDb, type Db } from "./client.ts";
import { MIGRATIONS_FOLDER, migrationsDigest, runMigrations } from "./migrate.ts";
import { isLoopbackHost, isRdsHost, poolConfig, redactUrl, testDatabaseUrl, withDatabase } from "./url.ts";

export interface TestDatabase<TSchema extends Record<string, unknown> = Record<string, never>> {
  /** Connection URL of this test's own database. */
  url: string;
  name: string;
  db: Db<TSchema>;
  /** Closes the pool and drops the database. */
  drop(): Promise<void>;
}

/** The admin connection this file needs. pg.Client fits it. A test hands in a fake. */
export interface AdminClient {
  connect(): Promise<unknown>;
  query<R extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: R[]; rowCount: number | null }>;
  end(): Promise<unknown>;
}

export interface TestDatabaseOptions<TSchema extends Record<string, unknown>> {
  schema?: TSchema;
  /** Server to create the database on. Default: TEST_DATABASE_URL. */
  adminUrl?: string;
  /** Default: packages/db/migrations. */
  migrationsFolder?: string;
  /** Opens an admin connection. Default: a pg.Client. */
  connectAdmin?: (config: pg.ClientConfig) => AdminClient;
  /** Applies the migrations to a new template. Default: runMigrations. */
  migrate?: (url: string, folder: string) => Promise<unknown>;
}

const TEMPLATE_LOCK_KEY = 0x6e643a74706cn; // "nd:tpl"
const STALE_AFTER_SECONDS = 2 * 60 * 60;
// Several checkouts may share one local server, each with its own migrations. Keep their templates
// so they do not rebuild each other's on every run.
const KEEP_TEMPLATES = 12;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;

/**
 * Tests create and drop databases, so they run only on a server of their own: loopback, or a
 * remote host someone opted into with ALLOW_REMOTE_TEST_DB=1. Never RDS, opt-in or not.
 */
export function assertTestServer(adminUrl: string): void {
  const host = new URL(adminUrl).hostname;
  if (isRdsHost(host)) {
    throw new Error(`createTestDatabase: refusing ${host}. Tests never create databases on RDS.`);
  }
  if (!isLoopbackHost(host) && !envFlag("ALLOW_REMOTE_TEST_DB")) {
    throw new Error(
      `createTestDatabase: refusing ${host}. Tests run on a local server. ` +
        "Set ALLOW_REMOTE_TEST_DB=1 to use a remote test server on purpose.",
    );
  }
}

type Deps = { connectAdmin: (config: pg.ClientConfig) => AdminClient; migrate: (url: string, folder: string) => Promise<unknown> };

async function openAdmin(deps: Deps, adminUrl: string): Promise<AdminClient> {
  assertTestServer(adminUrl);
  const client = deps.connectAdmin(poolConfig(adminUrl, { application_name: "app-test-admin" }));
  try {
    await client.connect();
  } catch (err) {
    const code = (err as { code?: string }).code;
    const hint =
      code === "ECONNREFUSED"
        ? "Nothing is listening. Start the repo's local Postgres, or set TEST_DATABASE_URL."
        : "Check TEST_DATABASE_URL.";
    throw new Error(`createTestDatabase: cannot reach Postgres at ${redactUrl(adminUrl)}. ${hint}`, { cause: err });
  }
  return client;
}

/** Retry while another backend is still leaving a database we need sole use of. */
async function retryBusy<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const busy = /being accessed by other users/.test((err as Error).message);
      if (!busy || attempt >= 20) throw err;
      await sleep(50 * (attempt + 1));
    }
  }
}

async function databaseExists(client: AdminClient, name: string): Promise<boolean> {
  const r = await client.query("select 1 from pg_database where datname = $1", [name]);
  return r.rowCount === 1;
}

/**
 * Templates are cloned under a SHARED advisory lock and built or pruned under the EXCLUSIVE one.
 * So a prune never drops a template another test is cloning (it waits for every clone in flight),
 * and a clone never starts while a build or prune runs.
 */
async function withTemplateLock<T>(admin: AdminClient, mode: "shared" | "exclusive", fn: () => Promise<T>): Promise<T> {
  const [lock, unlock] =
    mode === "shared" ? ["pg_advisory_lock_shared", "pg_advisory_unlock_shared"] : ["pg_advisory_lock", "pg_advisory_unlock"];
  await admin.query(`select ${lock}($1)`, [TEMPLATE_LOCK_KEY.toString()]);
  try {
    return await fn();
  } finally {
    await admin.query(`select ${unlock}($1)`, [TEMPLATE_LOCK_KEY.toString()]);
  }
}

async function buildTemplate(deps: Deps, admin: AdminClient, adminUrl: string, template: string, folder: string): Promise<void> {
  if (await databaseExists(admin, template)) return;
  // Builds happen only under the exclusive lock this caller holds, so any other build database is
  // one a killed run left behind.
  const orphans = await admin.query<{ datname: string }>(`select datname from pg_database where datname like 'nd\\_tplbuild\\_%'`);
  for (const { datname } of orphans.rows) {
    await admin.query(`drop database if exists ${quoteIdent(datname)} with (force)`).catch(() => {});
  }
  const building = `nd_tplbuild_${randomBytes(4).toString("hex")}`;
  await admin.query(`create database ${quoteIdent(building)}`);
  try {
    await deps.migrate(withDatabase(adminUrl, building), folder);
    await retryBusy(() => admin.query(`alter database ${quoteIdent(building)} rename to ${quoteIdent(template)}`));
  } catch (err) {
    await admin.query(`drop database if exists ${quoteIdent(building)} with (force)`).catch(() => {});
    throw err;
  }
  // Older templates belong to older migrations. Keep a few for other branches. Safe here: the
  // exclusive lock means no clone is in flight.
  const old = await admin.query<{ datname: string }>(
    `select datname from pg_database where datname like 'nd\\_tpl\\_%' and datname <> $1 order by oid desc offset $2`,
    [template, KEEP_TEMPLATES - 1],
  );
  for (const { datname } of old.rows) {
    await admin.query(`drop database if exists ${quoteIdent(datname)}`).catch(() => {});
  }
}

/** Clone the digest's template into `name`, building the template first when it is missing. */
async function cloneTemplate(deps: Deps, admin: AdminClient, adminUrl: string, template: string, folder: string, name: string): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const cloned = await withTemplateLock(admin, "shared", async () => {
      if (!(await databaseExists(admin, template))) return false;
      await retryBusy(() => admin.query(`create database ${quoteIdent(name)} template ${quoteIdent(template)}`));
      return true;
    });
    if (cloned) return;
    await withTemplateLock(admin, "exclusive", () => buildTemplate(deps, admin, adminUrl, template, folder));
  }
  throw new Error(`createTestDatabase: template ${template} kept disappearing. Is another run pruning it?`);
}

async function dropStale(admin: AdminClient, nowSeconds: number): Promise<void> {
  const r = await admin.query<{ datname: string }>(`select datname from pg_database where datname like 'nd\\_test\\_%'`);
  const cutoff = nowSeconds - STALE_AFTER_SECONDS;
  for (const { datname } of r.rows) {
    const born = Number(datname.split("_")[2]);
    if (Number.isFinite(born) && born < cutoff) {
      await admin.query(`drop database if exists ${quoteIdent(datname)} with (force)`).catch(() => {});
    }
  }
}

export async function createTestDatabase<TSchema extends Record<string, unknown> = Record<string, never>>(
  opts: TestDatabaseOptions<TSchema> = {},
): Promise<TestDatabase<TSchema>> {
  const deps: Deps = {
    connectAdmin: opts.connectAdmin ?? ((config) => new pg.Client(config) as unknown as AdminClient),
    migrate: opts.migrate ?? ((url, folder) => runMigrations(url, { folder })),
  };
  const adminUrl = opts.adminUrl ?? testDatabaseUrl();
  const folder = opts.migrationsFolder ?? MIGRATIONS_FOLDER;
  const template = `nd_tpl_${migrationsDigest(folder).slice(0, 16)}`;
  const nowSeconds = Math.floor(Date.now() / 1000);
  const name = `nd_test_${nowSeconds}_${randomBytes(4).toString("hex")}`;

  const admin = await openAdmin(deps, adminUrl);
  try {
    await cloneTemplate(deps, admin, adminUrl, template, folder, name);
    await dropStale(admin, nowSeconds);
  } finally {
    await admin.end();
  }

  const url = withDatabase(adminUrl, name);
  const db = createDb<TSchema>({ url, max: 5, applicationName: "app-test", ...(opts.schema ? { schema: opts.schema } : {}) });
  let dropped = false;
  return {
    url,
    name,
    db,
    async drop() {
      if (dropped) return;
      dropped = true;
      await db.close();
      const a = await openAdmin(deps, adminUrl);
      try {
        await a.query(`drop database if exists ${quoteIdent(name)} with (force)`);
      } finally {
        await a.end();
      }
    },
  };
}

/** Run `fn` against a fresh migrated database, dropped afterwards whatever happens. */
export async function withTestDatabase<TSchema extends Record<string, unknown>, T>(
  opts: TestDatabaseOptions<TSchema>,
  fn: (t: TestDatabase<TSchema>) => Promise<T>,
): Promise<T> {
  const t = await createTestDatabase(opts);
  try {
    return await fn(t);
  } finally {
    await t.drop();
  }
}
