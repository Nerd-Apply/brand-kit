// Managed by nerdapply-shared (repo-kit/files/packages/kernel/src/log.ts). Do not edit it in this
// repo. Change it in nerdapply-shared, and the daily sweep brings the new copy here by pull request.
//
// The one door for logs (nerdapply-shared codebase/STANDARD.md §4). Logs carry ids and counts,
// never a person's contact details or student data. So every line is scrubbed here: an email
// address keeps only its domain, and a phone number is cut. Each line is one JSON object, so
// CloudWatch and Vercel can filter on its fields. It runs in the browser too (no Node-only imports).
//
//   const log = logger("files");
//   log.info("listed", { files: 12, org: "org_123" });
//   log.error("read failed", err);   // an Error logs its name and scrubbed message, never its stack
//
// A line looks like {"level":"info","scope":"files","msg":"listed","detail":{"files":12,...}}.

export type Level = "debug" | "info" | "warn" | "error";

const EMAIL = /([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const PHONE = /(?<![\w.-])(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(?![\w])/g;

/**
 * A Message-Id (the id of an email, like CAH...@mail.gmail.com) also has an @. It is an id, not a
 * person, and logs need ids to find the thread again, so it is kept. It is told apart by its
 * shape: a mail server's host, or a long machine-made local part a person never has.
 */
function isMessageId(local: string, domain: string): boolean {
  const host = domain.toLowerCase();
  if (host === "mail.gmail.com" || host.endsWith(".prod.outlook.com")) return true;
  if (host.endsWith(".outlook.com") && local.length > 20) return true;
  return local.length >= 30 || /[=$]/.test(local);
}

/** Email addresses become `<email@domain>`. Phone numbers become `<phone>`. Message-Ids stay. */
export function scrub(text: string): string {
  return text
    .replace(EMAIL, (m, local: string, domain: string) => (isMessageId(local, domain) ? m : `<email@${domain}>`))
    .replace(PHONE, "<phone>");
}

/** A value with every string in it scrubbed. An Error becomes its name and scrubbed message. */
export function scrubValue(v: unknown, depth = 0): unknown {
  if (typeof v === "string") return scrub(v);
  if (v instanceof Error) return { error: v.name, message: scrub(v.message) };
  // A Date (or anything with toJSON) logs as JSON.stringify would write it, not as {}.
  if (v !== null && typeof v === "object" && typeof (v as { toJSON?: unknown }).toJSON === "function") {
    return scrubValue((v as { toJSON: () => unknown }).toJSON(), depth);
  }
  if (typeof v === "bigint") return v.toString();
  if (v === null || typeof v !== "object") return v;
  // Deeper than this is cut, not passed on unscrubbed.
  if (depth > 4) return "[cut]";
  if (Array.isArray(v)) return v.map((x) => scrubValue(x, depth + 1));
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrubValue(x, depth + 1)]));
}

/** Where lines go. The console by default. A test may catch them with setLogWriter(). */
export type LogWriter = (level: Level, line: string) => void;

const consoleWriter: LogWriter = (level, line) => {
  // The one place the console is used.
  (level === "debug" ? console.debug : level === "info" ? console.log : level === "warn" ? console.warn : console.error)(line);
};
let writer: LogWriter = consoleWriter;

/** Tests: send lines here instead of the console. Pass nothing to go back to the console. */
export function setLogWriter(next?: LogWriter): void {
  writer = next ?? consoleWriter;
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    // A loop in the detail: say so, without the detail.
    return JSON.stringify({ level: "error", msg: "log line could not be written as JSON" });
  }
}

export interface Logger {
  debug(message: string, ...detail: unknown[]): void;
  info(message: string, ...detail: unknown[]): void;
  warn(message: string, ...detail: unknown[]): void;
  error(message: string, ...detail: unknown[]): void;
}

/** A logger for one part of the code. Every line names its scope. */
export function logger(scope: string): Logger {
  const write = (level: Level, message: string, detail: unknown[]) => {
    const rest = detail.map((d) => scrubValue(d));
    const line: Record<string, unknown> = { level, scope, msg: scrub(message) };
    if (rest.length === 1) line.detail = rest[0];
    else if (rest.length > 1) line.detail = rest;
    writer(level, safeJson(line));
  };
  return {
    debug: (m, ...d) => write("debug", m, d),
    info: (m, ...d) => write("info", m, d),
    warn: (m, ...d) => write("warn", m, d),
    error: (m, ...d) => write("error", m, d),
  };
}

/** One JSON line exactly as given, scrubbed. For a Lambda whose logs are read as events. */
export function logJson(event: Record<string, unknown>, level: Level = "info"): void {
  writer(level, safeJson(scrubValue(event)));
}

/** One plain line, scrubbed, with no JSON. A script's output, or a marker a person greps for. */
export function print(text: string, level: Level = "info"): void {
  writer(level, scrub(text));
}
