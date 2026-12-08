// Managed by nerdapply-shared (repo-kit/files/packages/llm/src/model.ts). Do not edit it in this
// repo. Change it in nerdapply-shared, and the daily sweep brings the new copy here by pull request.
//
// The one place a model is called (nerdapply-shared codebase/STANDARD.md §4). Every call goes
// through generate(). callStructured() and callText() are built on it.
//
// The order of a call: pick the model, estimate the worst case, check the cap (before EVERY try,
// retries included), call Vertex, meter every response that came back (a billed answer that fails
// a later check is still spend), then validate.
//
// Models: Gemini 3.8 Flash on Vertex (gemini-3.8-flash) by default. LLM_MODEL or a call's `model`
// picks another only after it has won a head-to-head on the repo's eval set (company rules). Gemini
// 3.1 Pro is refused outright.
//
// Ported from nerdapply-pipeline packages/llm/src/generate.ts (callStructured, callTurn).
import type { Content, GenerateContentConfig, GenerateContentResponse } from "@google/genai";
import { ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { env } from "../../kernel/src/env.ts";
import { logger, scrub } from "../../kernel/src/log.ts";
import { NO_USAGE, addUsage, estimateTokens, priceUsage, worstCaseUsd, type Priced, type Usage } from "./price.ts";
import { checkCap, meterResponse, type SpendHooks } from "./spend.ts";
import type { GenerateClient } from "./vertex.ts";

export const DEFAULT_MODEL = "gemini-3.8-flash";
const REFUSED_MODELS = /gemini-3\.1-pro/i;

/** The model a call runs on: the call's own, else LLM_MODEL, else gemini-3.8-flash. */
export function pickModel(requested?: string): string {
  const model = requested ?? env("LLM_MODEL") ?? DEFAULT_MODEL;
  if (REFUSED_MODELS.test(model)) throw new Error(`${model} is never used (company rules: never Gemini 3.1 Pro)`);
  return model;
}

export interface ModelDeps {
  client: GenerateClient;
  spend: SpendHooks;
  now?: () => Date;
  /** Waits between retries. Tests pass a no-op. */
  sleep?: (ms: number) => Promise<void>;
}

/** A call that failed. Carries what it had already cost. */
export class LlmCallError extends Error {
  constructor(
    message: string,
    readonly priced: Priced,
    readonly attempts: number,
  ) {
    super(message);
    this.name = "LlmCallError";
  }
}

/** 429, 408, 5xx and network errors are waited out. Any other 4xx is final. */
export function isTransient(error: unknown): boolean {
  const e = error as { status?: unknown; code?: unknown; message?: unknown } | null;
  const status = typeof e?.status === "number" ? e.status : typeof e?.code === "number" ? e.code : null;
  if (status !== null) return status === 429 || status === 408 || status >= 500;
  return /ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|fetch failed|RESOURCE_EXHAUSTED|UNAVAILABLE/i.test(String(e?.message ?? ""));
}

/** Error text safe for a log. The SDK's message can echo request parts, so it is scrubbed and cut short. */
function errorText(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  return scrub(msg.replace(/\s+/g, " ")).slice(0, 300);
}

/**
 * Vertex refuses a user turn that holds function responses followed by text. The same parts sent
 * as two user turns (responses, then the text) are accepted. This makes that copy for the wire.
 */
export function splitToolTurns(contents: Content[]): Content[] {
  const out: Content[] = [];
  for (const content of contents) {
    const parts = content.parts ?? [];
    const responses = parts.filter((p) => p.functionResponse);
    if (content.role !== "user" || !responses.length || responses.length === parts.length) {
      out.push(content);
      continue;
    }
    out.push({ role: "user", parts: responses });
    out.push({ role: "user", parts: parts.filter((p) => !p.functionResponse) });
  }
  return out;
}

function usageOf(r: GenerateContentResponse): Usage {
  const u = r.usageMetadata;
  return {
    promptTokens: u?.promptTokenCount ?? 0,
    cachedTokens: u?.cachedContentTokenCount ?? 0,
    candidateTokens: u?.candidatesTokenCount ?? 0,
    thoughtTokens: u?.thoughtsTokenCount ?? 0,
    trafficType: u?.trafficType ?? undefined,
  };
}

function textOf(v: unknown): string {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map(textOf).join("");
  if (v && typeof v === "object") {
    const o = v as { text?: unknown; parts?: unknown; functionResponse?: unknown; functionCall?: unknown };
    return textOf(o.text) + textOf(o.parts) + (o.functionResponse || o.functionCall ? JSON.stringify(o.functionResponse ?? o.functionCall) : "");
  }
  return "";
}

export interface GenerateRequest {
  /** What the call is for. The repo's pauseAt decides how close to the cap it may run. */
  purpose: string;
  /** What kind of call, for logs and the meter ("classify", "brief"). Never the text. */
  label: string;
  /** Default: pickModel(). */
  model?: string;
  contents: Content[];
  /** Passed to Vertex. maxOutputTokens defaults to 4096 so the worst case is bounded. */
  config?: GenerateContentConfig;
  /** Input tokens the request counts for, when the text estimate is too low (files, many tools). */
  extraInputTokens?: number;
}

export interface GenerateResult {
  response: GenerateContentResponse;
  model: string;
  usage: Usage;
  priced: Priced;
  ms: number;
}

/** The one function every model call goes through: cap, call, meter. Retries only what is transient. */
export async function generate(deps: ModelDeps, req: GenerateRequest): Promise<GenerateResult> {
  const now = deps.now ?? (() => new Date());
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const model = pickModel(req.model);
  const config: GenerateContentConfig = { ...req.config, maxOutputTokens: req.config?.maxOutputTokens ?? 4096 };
  const est = estimateTokens(textOf(req.contents), textOf(config.systemInstruction)) + 500 + (req.extraInputTokens ?? 0);
  const worst = worstCaseUsd(model, est, config.maxOutputTokens ?? 4096, now().getTime());
  const contents = splitToolTurns(req.contents);
  const started = Date.now();
  for (let waits = 0; ; waits++) {
    await checkCap(deps.spend, { purpose: req.purpose, worstCaseUsd: worst, now: now() });
    let response: GenerateContentResponse;
    try {
      response = await deps.client.models.generateContent({ model, contents, config });
    } catch (error) {
      if (isTransient(error) && waits < 4 && !config.abortSignal?.aborted) {
        await sleep(2000 * 2 ** waits);
        continue;
      }
      throw new LlmCallError(`${req.label}: ${model} refused: ${errorText(error)}`, { tokensIn: 0, tokensOut: 0, usd: 0 }, waits + 1);
    }
    const usage = usageOf(response);
    const priced = priceUsage(model, usage, now().getTime());
    await meterResponse(deps.spend, { model, purpose: req.purpose, label: req.label, usage, priced, now: now() });
    const ms = Date.now() - started;
    logger("llm").info("model call", { label: req.label, purpose: req.purpose, model, tokensIn: priced.tokensIn, tokensOut: priced.tokensOut, usd: priced.usd, ms });
    return { response, model, usage, priced, ms };
  }
}

export type Thinking = "minimal" | "low" | "medium" | "high";
const THINKING: Record<Thinking, ThinkingLevel> = {
  minimal: ThinkingLevel.MINIMAL,
  low: ThinkingLevel.LOW,
  medium: ThinkingLevel.MEDIUM,
  high: ThinkingLevel.HIGH,
};

export interface TextCall {
  purpose: string;
  label: string;
  model?: string;
  system: string;
  prompt: string;
  maxOutputTokens?: number;
  thinking?: Thinking;
  /** A fixed sampling seed, so the same input gets the same answer as far as the API allows. */
  seed?: number;
  /** Files the model reads beside the prompt, sent inline. */
  files?: { mimeType: string; data: Uint8Array }[];
  /** Input tokens the files count for (a PDF page is about 560). */
  fileTokens?: number;
}

export interface StructuredCall<T> extends TextCall {
  schema: z.ZodType<T>;
  /** Answers that are empty, not JSON or fail the schema are tried this many times in all. Default 2. */
  attempts?: number;
}

export interface CallResult<T> {
  value: T;
  model: string;
  /** Summed over every attempt. Each was billed. */
  usage: Usage;
  priced: Priced;
  attempts: number;
  ms: number;
}

/** zod to the JSON Schema Vertex takes as responseJsonSchema. Vertex refuses `$schema` at the root. */
export function toResponseSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { io: "output", unrepresentable: "any" }) as Record<string, unknown>;
  delete json.$schema;
  return json;
}

/** The answer as JSON. A fenced or trailing-word answer is read from its outermost object. */
export function parseAnswer(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end <= start) return undefined;
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      return undefined;
    }
  }
}

function request(call: TextCall, extra: GenerateContentConfig): GenerateRequest {
  const fileParts = (call.files ?? []).map((f) => ({ inlineData: { mimeType: f.mimeType, data: Buffer.from(f.data).toString("base64") } }));
  return {
    purpose: call.purpose,
    label: call.label,
    ...(call.model ? { model: call.model } : {}),
    contents: [{ role: "user", parts: [...fileParts, { text: call.prompt }] }],
    extraInputTokens: call.fileTokens ?? 0,
    config: {
      systemInstruction: call.system,
      maxOutputTokens: call.maxOutputTokens ?? 4096,
      temperature: 0,
      ...(call.seed !== undefined ? { seed: call.seed } : {}),
      ...(call.thinking ? { thinkingConfig: { thinkingLevel: THINKING[call.thinking] } } : {}),
      ...extra,
    },
  };
}

/** One turn in, one schema-checked object out. A malformed answer fails here, never halfway through a write. */
export async function callStructured<T>(deps: ModelDeps, call: StructuredCall<T>): Promise<CallResult<T>> {
  const attempts = call.attempts ?? 2;
  const req = request(call, { responseMimeType: "application/json", responseJsonSchema: toResponseSchema(call.schema) });
  let usage = NO_USAGE;
  let priced: Priced = { tokensIn: 0, tokensOut: 0, usd: 0 };
  let lastError = "";
  const started = Date.now();
  for (let attempt = 1; attempt <= attempts; attempt++) {
    let r: GenerateResult;
    try {
      r = await generate(deps, req);
    } catch (e) {
      if (e instanceof LlmCallError) throw new LlmCallError(e.message, priced, attempt);
      throw e;
    }
    usage = addUsage(usage, r.usage);
    priced = { tokensIn: priced.tokensIn + r.priced.tokensIn, tokensOut: priced.tokensOut + r.priced.tokensOut, usd: priced.usd + r.priced.usd };
    const text = r.response.text;
    if (!text) {
      lastError = `no answer (finish reason ${r.response.candidates?.[0]?.finishReason ?? "unknown"})`;
      continue;
    }
    const json = parseAnswer(text);
    if (json === undefined) {
      lastError = "the answer is not JSON";
      continue;
    }
    const parsed = call.schema.safeParse(json);
    if (parsed.success) return { value: parsed.data, model: r.model, usage, priced, attempts: attempt, ms: Date.now() - started };
    lastError = `the answer fails the schema at ${parsed.error.issues.slice(0, 3).map((i) => i.path.join(".")).join(", ")}`;
  }
  throw new LlmCallError(`${call.label}: ${lastError}`, priced, attempts);
}

/** One turn in, plain text out. An empty answer is an error, not an empty string. */
export async function callText(deps: ModelDeps, call: TextCall): Promise<CallResult<string>> {
  const r = await generate(deps, request(call, {}));
  const text = r.response.text;
  if (!text) {
    throw new LlmCallError(`${call.label}: no answer (finish reason ${r.response.candidates?.[0]?.finishReason ?? "unknown"})`, r.priced, 1);
  }
  return { value: text, model: r.model, usage: r.usage, priced: r.priced, attempts: 1, ms: r.ms };
}
