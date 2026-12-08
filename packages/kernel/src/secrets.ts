// Managed by nerdapply-shared (repo-kit/files/packages/kernel/src/secrets.ts). Do not edit it in
// this repo. Change it in nerdapply-shared, and the daily sweep brings the new copy here by pull
// request.
//
// The one door for AWS Secrets Manager (nerdapply-shared codebase/STANDARD.md §4).
//   - One client per process, made on first use.
//   - Each secret is read once per process and the promise is cached. A failed read is not
//     cached, so the next call tries again.
//   - A throttled or dropped read is retried a few times before it fails.
//   - Errors name the secret and the field. They never show a value, not even a part of one.
//   - A test swaps the reader with setSecretReader(), or the client with setSecretsClient().
import {
  GetSecretValueCommand,
  SecretsManagerClient,
  type SecretsManagerClientConfig,
} from "@aws-sdk/client-secrets-manager";
import { awsRegion } from "./env.ts";

export type SecretReader = (secretId: string) => Promise<string>;

/** The one call this file makes on a client. A test hands in a fake with the same shape. */
export interface SecretsClientLike {
  send(command: GetSecretValueCommand): Promise<{ SecretString?: string | undefined }>;
}

const RETRIES = 3;
const TRANSIENT = /Throttling|TooManyRequests|RequestLimitExceeded|InternalServiceError|ServiceUnavailable|TimeoutError|ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up/i;

let client: SecretsClientLike | undefined;
let pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** True for an error worth trying again: throttling, a server error, a dropped connection. */
export function isTransientAwsError(e: unknown): boolean {
  const err = e as { name?: unknown; code?: unknown; message?: unknown; $metadata?: { httpStatusCode?: number } } | null;
  const status = err?.$metadata?.httpStatusCode;
  if (typeof status === "number" && (status === 429 || status >= 500)) return true;
  return TRANSIENT.test(`${String(err?.name ?? "")} ${String(err?.code ?? "")} ${String(err?.message ?? "")}`);
}

async function readWith(c: SecretsClientLike, secretId: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const out = await c.send(new GetSecretValueCommand({ SecretId: secretId }));
      if (typeof out.SecretString !== "string") throw new Error(`secret ${secretId} has no string value`);
      return out.SecretString;
    } catch (e) {
      if (attempt >= RETRIES || !isTransientAwsError(e)) throw e;
      await pause(100 * 2 ** (attempt - 1));
    }
  }
}

const awsReader: SecretReader = (secretId) => {
  client ??= new SecretsManagerClient({ region: awsRegion() });
  return readWith(client, secretId);
};

let reader: SecretReader = awsReader;
const cache = new Map<string, Promise<string>>();

/** Tests: read secrets from here instead of AWS. Pass nothing to go back to AWS. Clears the cache. */
export function setSecretReader(next?: SecretReader): void {
  reader = next ?? awsReader;
  cache.clear();
}

/**
 * Tests: use this client (a fake) for AWS reads, and this wait between retries. Pass nothing to go
 * back to a real client. Clears the cache.
 */
export function setSecretsClient(next?: SecretsClientLike, opts: { sleep?: (ms: number) => Promise<void> } = {}): void {
  client = next;
  pause = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  reader = awsReader;
  cache.clear();
}

/** The whole secret string, read once per process. */
export function secretString(secretId: string): Promise<string> {
  const hit = cache.get(secretId);
  if (hit) return hit;
  const p = reader(secretId);
  p.catch(() => cache.delete(secretId));
  cache.set(secretId, p);
  return p;
}

export interface ReadOptions {
  /** Sign the read with these credentials (a web app on Vercel signs in with its own role). */
  credentials?: SecretsManagerClientConfig["credentials"];
  /** Default: env.ts awsRegion(). */
  region?: string;
}

/**
 * One read, not cached. For a caller that keeps its own copy, or must see a changed secret without
 * a restart. With credentials or a region it uses a client of its own, closed after the read. A
 * reader or client set for tests answers instead.
 */
export async function readSecret(secretId: string, opts: ReadOptions = {}): Promise<string> {
  if (reader !== awsReader || client || (!opts.credentials && !opts.region)) return reader(secretId);
  const own = new SecretsManagerClient({
    region: opts.region ?? awsRegion(),
    ...(opts.credentials ? { credentials: opts.credentials } : {}),
  });
  try {
    return await readWith(own, secretId);
  } finally {
    own.destroy();
  }
}

/** Parses a secret as a JSON object. The error never quotes the text, which JSON.parse would do. */
function parseObject(secretId: string, raw: string): Record<string, unknown> {
  if (!raw.startsWith("{")) throw new Error(`secret ${secretId} is not a JSON object`);
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new Error(`secret ${secretId} is not valid JSON`);
  }
}

/** A JSON secret, parsed. Throws when the secret is not a JSON object. */
export async function secretJson(secretId: string): Promise<Record<string, unknown>> {
  return parseObject(secretId, (await secretString(secretId)).trim());
}

export interface FieldOptions {
  /** A plain (non-JSON) secret is the value itself. Default true. */
  plainAllowed?: boolean;
  /** A Google service-account key (a JSON object with type "service_account") is returned whole. */
  serviceAccountWhole?: boolean;
}

/**
 * One field of a secret: the first of `keys` that holds a non-empty string. A plain secret is its
 * own value unless plainAllowed is false.
 */
export async function secretField(secretId: string, keys: string | string[], opts: FieldOptions = {}): Promise<string> {
  const names = Array.isArray(keys) ? keys : [keys];
  const raw = (await secretString(secretId)).trim();
  if (!raw) throw new Error(`secret ${secretId} is empty`);
  if (!raw.startsWith("{")) {
    if (opts.plainAllowed === false) throw new Error(`secret ${secretId} is not a JSON object`);
    return raw;
  }
  const obj = parseObject(secretId, raw);
  if (opts.serviceAccountWhole && obj.type === "service_account") return raw;
  for (const k of names) {
    const v = obj[k];
    if (typeof v === "string" && v) return v;
  }
  throw new Error(`secret ${secretId} holds none of ${names.join(", ")}`);
}

/** "<id>#<field>" is that field of a JSON secret. "<id>" is the whole string. */
export function secretRef(ref: string): Promise<string> {
  const hash = ref.indexOf("#");
  return hash === -1
    ? secretString(ref)
    : secretField(ref.slice(0, hash), ref.slice(hash + 1), { plainAllowed: false });
}
