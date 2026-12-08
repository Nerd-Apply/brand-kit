// Managed by nerdapply-shared (repo-kit/files/packages/db/src/url.ts). Do not edit it in this repo.
// Change it in nerdapply-shared, and the daily sweep brings the new copy here by pull request.
//
// Where the database is, and how to connect to it safely.
//
// DATABASE_URL names the application database. TEST_DATABASE_URL names the server tests clone
// their databases on. Neither is ever guessed: unset is an error that names the variable. A repo's
// local tooling (its db:up script, its .env.example) sets them.
//
// TLS is decided here and nowhere else. node-postgres lets `sslmode` in a URL override any `ssl`
// object passed beside it, and it treats `sslmode=require` as verify-full against the system CAs,
// so an RDS URL fails verification (RDS certificates chain to Amazon's own RDS roots). So the ssl
// parameters are taken out of the URL and the `ssl` option is built here. An RDS host always gets
// TLS verified against the RDS CA bundle (rds-ca.ts). A loopback host never uses TLS. Any other
// host gets verified TLS unless its URL says sslmode=disable.
//
// The kernel is imported by relative path, not by package name. Each repo names its packages its
// own way (@pipeline/kernel, @desk/kernel), and this file must be the same in every repo. The kit
// plants packages/kernel beside packages/db, so the relative path is the same everywhere.
import type { PoolConfig } from "pg";
import { env } from "../../kernel/src/env.ts";
import { RDS_US_EAST_1_CA } from "./rds-ca.ts";

/** The application database: DATABASE_URL. */
export function databaseUrl(): string {
  const url = env("DATABASE_URL");
  if (!url) throw new Error("DATABASE_URL is not set. Nothing falls back to a guessed database.");
  return url;
}

/**
 * The server tests run against: TEST_DATABASE_URL. Never DATABASE_URL, which may name a shared
 * database. Tests never use this database directly. createTestDatabase() connects to it as admin
 * and clones a fresh, migrated database per call.
 */
export function testDatabaseUrl(): string {
  const url = env("TEST_DATABASE_URL");
  if (!url) throw new Error("TEST_DATABASE_URL is not set. Tests never fall back to DATABASE_URL.");
  return url;
}

/** The same server and credentials, another database. */
export function withDatabase(url: string, database: string): string {
  const u = new URL(url);
  u.pathname = `/${encodeURIComponent(database)}`;
  return u.toString();
}

export function databaseName(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
}

/** A URL safe to print: the password is replaced. */
export function redactUrl(url: string): string {
  try {
    const u = new URL(url);
    if (u.password) u.password = "***";
    return u.toString();
  } catch {
    return "<unparseable database url>";
  }
}

const SSL_PARAMS = ["sslmode", "ssl", "sslcert", "sslkey", "sslrootcert", "sslnegotiation", "uselibpqcompat"];
const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function isRdsHost(host: string): boolean {
  return /\.rds\.amazonaws\.com$/i.test(host);
}

/**
 * An RDS Proxy endpoint (<name>.proxy-<id>.<region>.rds.amazonaws.com). It presents an ACM
 * certificate that chains to Amazon's public roots, not the RDS CA, so the system store verifies it.
 */
export function isRdsProxyHost(host: string): boolean {
  return isRdsHost(host) && /\.proxy-[a-z0-9]+\./i.test(host);
}

export function isLoopbackHost(host: string): boolean {
  return LOOPBACK.has(host);
}

export type TlsMode = "off" | "verify-rds" | "verify-system" | "no-verify";

/** How a URL will be connected: decided from the host first, then from `sslmode`. */
export function tlsMode(url: string): TlsMode {
  const u = new URL(url);
  const sslmode = u.searchParams.get("sslmode");
  if (isRdsProxyHost(u.hostname)) return "verify-system";
  if (isRdsHost(u.hostname)) return "verify-rds";
  if (LOOPBACK.has(u.hostname) || sslmode === "disable") return "off";
  if (sslmode === "no-verify") return "no-verify";
  return "verify-system";
}

/** node-postgres options for a URL, with TLS decided by `tlsMode`. */
export function poolConfig(url: string, extra: PoolConfig = {}): PoolConfig {
  const u = new URL(url);
  const mode = tlsMode(url);
  for (const p of SSL_PARAMS) u.searchParams.delete(p);
  const ssl =
    mode === "off"
      ? false
      : mode === "verify-rds"
        ? { ca: RDS_US_EAST_1_CA, rejectUnauthorized: true, servername: u.hostname }
        : mode === "no-verify"
          ? { rejectUnauthorized: false }
          : { rejectUnauthorized: true };
  return { ...extra, connectionString: u.toString(), ssl };
}
