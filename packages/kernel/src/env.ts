// Managed by nerdapply-shared (repo-kit/files/packages/kernel/src/env.ts). Do not edit it in this
// repo. Change it in nerdapply-shared, and the daily sweep brings the new copy here by pull request.
//
// The one door for environment variables (nerdapply-shared codebase/STANDARD.md §4). Nothing else
// reads process.env. nd-guard's `env` door holds that.
//
// Reads happen when called, never at import, so a test or a Lambda can set a value first.
// Errors name the variable. They never show a value.

/** A variable's value, trimmed. Undefined when unset or blank. */
export function env(name: string): string | undefined {
  const v = process.env[name];
  if (v === undefined) return undefined;
  const t = v.trim();
  return t === "" ? undefined : t;
}

/** A variable that must be set. */
export function requireEnv(name: string): string {
  const v = env(name);
  if (v === undefined) throw new Error(`${name} is not set`);
  return v;
}

/** The first of several names that is set (an old and a new name for one setting). */
export function envFirst(...names: string[]): string | undefined {
  for (const n of names) {
    const v = env(n);
    if (v !== undefined) return v;
  }
  return undefined;
}

/** "1", "true", "yes" and "on" (any case) are true. Anything else, or unset, is false. */
export function envFlag(name: string): boolean {
  return /^(1|true|yes|on)$/i.test(env(name) ?? "");
}

/** A number. Unset gives the fallback. A value that is not a number is an error, not a guess. */
export function envNumber(name: string, fallback?: number): number | undefined {
  const raw = env(name);
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error(`${name} is not a number`);
  return n;
}

/** A whole number. Unset gives the fallback. */
export function envInt(name: string, fallback?: number): number | undefined {
  const n = envNumber(name, fallback);
  if (n !== undefined && !Number.isInteger(n)) throw new Error(`${name} is not a whole number`);
  return n;
}

/** One of a fixed set of values. Unset gives the fallback. */
export function envOneOf<const T extends string>(name: string, allowed: readonly T[], fallback: T): T {
  const raw = env(name);
  if (raw === undefined) return fallback;
  if (!(allowed as readonly string[]).includes(raw)) {
    throw new Error(`${name} must be one of ${allowed.join(", ")}`);
  }
  return raw as T;
}

/** The AWS region. The one rule: AWS_REGION, else us-east-1, where every Nerd Apply resource lives. */
export function awsRegion(): string {
  return env("AWS_REGION") ?? "us-east-1";
}

/** True inside AWS Lambda. */
export function inLambda(): boolean {
  return env("AWS_LAMBDA_FUNCTION_NAME") !== undefined;
}

/** True in production (NODE_ENV=production): a deployed web app and every Lambda bundle. */
export function isProduction(): boolean {
  return env("NODE_ENV") === "production";
}

/** A copy of the whole environment, for the few places that hand it on (a child process). */
export function envSnapshot(): Record<string, string | undefined> {
  return { ...process.env };
}
