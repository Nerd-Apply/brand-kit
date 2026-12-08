// Managed by nerdapply-shared (repo-kit/files/packages/db/src/client.ts). Do not edit it in this
// repo. Change it in nerdapply-shared, and the daily sweep brings the new copy here by pull request.
//
// The one way to open the database. Everything goes through createDb (or createPool), so TLS, pool
// size and the application name are decided once. The URL comes from DATABASE_URL (url.ts).
//
// The schema is passed in, not imported. packages/db/schema holds the repo's own tables, and this
// file is the same in every repo. `createDb({ schema })` gives the typed relational API.
//
// The kernel is imported by relative path because package names differ per repo (see url.ts).
import type { ExtractTablesWithRelations } from "drizzle-orm";
import { drizzle, type NodePgDatabase, type NodePgQueryResultHKT } from "drizzle-orm/node-postgres";
import type { PgTransaction } from "drizzle-orm/pg-core";
import pg from "pg";
import { logger } from "../../kernel/src/log.ts";
import { databaseUrl, poolConfig } from "./url.ts";

export interface ConnectOptions {
  /** Default: DATABASE_URL. */
  url?: string;
  /** Pool size. Default 10. */
  max?: number;
  /** Shows in pg_stat_activity, so a stuck query names its owner. Default "app". */
  applicationName?: string;
  /** Milliseconds before the server cancels a statement. Default: no limit. */
  statementTimeoutMs?: number;
}

export function createPool(opts: ConnectOptions = {}): pg.Pool {
  const url = opts.url ?? databaseUrl();
  const pool = new pg.Pool(
    poolConfig(url, {
      max: opts.max ?? 10,
      application_name: opts.applicationName ?? "app",
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
      ...(opts.statementTimeoutMs ? { statement_timeout: opts.statementTimeoutMs } : {}),
    }),
  );
  // An idle client losing its connection must not crash the process. The next query reconnects.
  pool.on("error", (err) => {
    logger("db").error("idle client error", err);
  });
  return pool;
}

export type Db<TSchema extends Record<string, unknown> = Record<string, never>> = NodePgDatabase<TSchema> & {
  $client: pg.Pool;
  /** Ends the pool. Call once, when the process or test is done with the database. */
  close(): Promise<void>;
};

export function createDb<TSchema extends Record<string, unknown> = Record<string, never>>(
  opts: ConnectOptions & { schema?: TSchema; pool?: pg.Pool } = {},
): Db<TSchema> {
  const pool = opts.pool ?? createPool(opts);
  const db = opts.schema ? drizzle({ client: pool, schema: opts.schema }) : drizzle({ client: pool });
  let closed = false;
  return Object.assign(db as NodePgDatabase<TSchema> & { $client: pg.Pool }, {
    async close() {
      if (closed) return;
      closed = true;
      await pool.end();
    },
  });
}

/** A transaction on a Db: what `db.transaction(async (tx) => ...)` hands you. */
export type Tx<TSchema extends Record<string, unknown> = Record<string, never>> = PgTransaction<
  NodePgQueryResultHKT,
  TSchema,
  ExtractTablesWithRelations<TSchema>
>;

/** Either one, for repository functions that run inside or outside a transaction. */
export type DbOrTx<TSchema extends Record<string, unknown> = Record<string, never>> = NodePgDatabase<TSchema> | Tx<TSchema>;
