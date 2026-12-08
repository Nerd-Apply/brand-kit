// Managed by nerdapply-shared (repo-kit/files/packages/llm/src/price.ts). Do not edit it in this
// repo. Change it in nerdapply-shared, and the daily sweep brings the new copy here by pull request.
//
// What a model call costs. The API returns token counts, never dollars, so this file is the rate
// card. Ported from nerdapply-pipeline packages/llm/src/models.ts (itself from CCRR tokenMeter.ts).
//
//   uncached input = promptTokens - cachedTokens         (cached is inside prompt; billed once)
//   output         = candidateTokens + thoughtTokens      (thinking bills as output)
//   cache read     = cachedTokens x the cache-read rate
//
// A model with no row is priced at a dear row, never at zero, so a new model id can never
// under-count the spend cap.

/** $ per 1M tokens. */
export interface ModelRate {
  input: number;
  output: number;
  cacheRead: number;
  /** Writing a prompt cache (Claude's cache_control). Gemini's implicit cache writes nothing. */
  cacheWrite?: number;
  /** A call whose prompt is over `longOver` tokens is billed at `long`. */
  longOver?: number;
  long?: Omit<ModelRate, "longOver" | "long">;
}

/** 3.6 to 3.8 Flash are at half of list until this moment (the paid-tier promo). */
const PROMO_ENDS_MS = Date.parse("2027-01-01T00:00:00.000Z");

/** Claude rows (Anthropic's list on 6 Oct 2026). Matched in order. An unknown Claude id takes the dearest. */
const CLAUDE_RATES: readonly [RegExp, ModelRate][] = [
  [/claude-(?:fable|mythos)/, { input: 10, output: 50, cacheRead: 0.25, cacheWrite: 12.5 }],
  [/claude-opus-5-5/, { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 }],
  [/claude-opus-(?:5|4)/, { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 }],
  [/claude-sonnet-5/, { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 }],
  [/claude-sonnet-4/, { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 }],
  [
    /claude-haiku-5-5/,
    {
      input: 0.1,
      output: 0.5,
      cacheRead: 0.01,
      cacheWrite: 0.125,
      longOver: 100_000,
      long: { input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite: 0.625 },
    },
  ],
  [/claude-haiku-4/, { input: 1, output: 5, cacheRead: 0.1, cacheWrite: 1.25 }],
];
const CLAUDE_DEAREST: ModelRate = { input: 10, output: 50, cacheRead: 0.25, cacheWrite: 12.5 };

/** Gemini 3.x Pro on Vertex: $2 / $12 up to 200K prompt tokens, $4 / $18 above. */
const GEMINI_PRO: ModelRate = { input: 2, output: 12, cacheRead: 0.2, longOver: 200_000, long: { input: 4, output: 18, cacheRead: 0.4 } };

/** The row a model is billed at. */
export function ratesFor(model: string, atMs = Date.now()): ModelRate {
  if (model.includes("claude")) return CLAUDE_RATES.find(([re]) => re.test(model))?.[1] ?? CLAUDE_DEAREST;
  if (/gemini-[\d.]+-pro/.test(model)) return GEMINI_PRO;
  if (model.includes("flash-lite")) return { input: 0.3, output: 2.5, cacheRead: 0.03 };
  if (model.includes("3.5-flash")) return { input: 1.5, output: 9.0, cacheRead: 0.15 };
  if (/3\.[678]-flash/.test(model)) {
    return atMs < PROMO_ENDS_MS ? { input: 0.75, output: 3.75, cacheRead: 0.075 } : { input: 1.5, output: 7.5, cacheRead: 0.15 };
  }
  return { input: 1.5, output: 9.0, cacheRead: 0.15 };
}

function tierFor(r: ModelRate, promptTokens: number): Omit<ModelRate, "longOver" | "long"> {
  return r.long && r.longOver !== undefined && promptTokens > r.longOver ? r.long : r;
}

/** Priority PayGo bills 1.8x, Flex 0.5x (Vertex pricing page). */
const TRAFFIC_MULTIPLIER: Readonly<Record<string, number>> = { ON_DEMAND_PRIORITY: 1.8, ON_DEMAND_FLEX: 0.5 };

/** The usage block of one response, as the meter needs it. */
export interface Usage {
  /** Every prompt token, cached ones included. */
  promptTokens: number;
  /** Read from a cache. */
  cachedTokens: number;
  candidateTokens: number;
  thoughtTokens: number;
  trafficType?: string | undefined;
  /** Written to a prompt cache this call (Claude), billed at the cacheWrite rate. */
  cacheWriteTokens?: number | undefined;
}

export const NO_USAGE: Usage = { promptTokens: 0, cachedTokens: 0, candidateTokens: 0, thoughtTokens: 0 };

export function addUsage(a: Usage, b: Usage): Usage {
  return {
    promptTokens: a.promptTokens + b.promptTokens,
    cachedTokens: a.cachedTokens + b.cachedTokens,
    candidateTokens: a.candidateTokens + b.candidateTokens,
    thoughtTokens: a.thoughtTokens + b.thoughtTokens,
    trafficType: b.trafficType ?? a.trafficType,
    cacheWriteTokens: (a.cacheWriteTokens ?? 0) + (b.cacheWriteTokens ?? 0) || undefined,
  };
}

export interface Priced {
  /** What the meter records as tokens in and out. */
  tokensIn: number;
  tokensOut: number;
  usd: number;
}

export function priceUsage(model: string, u: Usage, atMs = Date.now()): Priced {
  const prompt = Math.max(0, u.promptTokens);
  const cached = Math.min(Math.max(0, u.cachedTokens), prompt);
  const out = Math.max(0, u.candidateTokens) + Math.max(0, u.thoughtTokens);
  const tokens = { tokensIn: prompt, tokensOut: out };
  // Provisioned capacity is bought by the hour. Billing its tokens again would count it twice.
  if (u.trafficType === "PROVISIONED_THROUGHPUT") return { ...tokens, usd: 0 };
  const m = TRAFFIC_MULTIPLIER[u.trafficType ?? ""] ?? 1;
  const r = tierFor(ratesFor(model, atMs), prompt);
  const written = Math.min(Math.max(0, u.cacheWriteTokens ?? 0), prompt - cached);
  const usd =
    (((prompt - cached - written) / 1e6) * r.input +
      (cached / 1e6) * r.cacheRead +
      (written / 1e6) * (r.cacheWrite ?? r.input) +
      (out / 1e6) * r.output) *
    m;
  return { ...tokens, usd };
}

/**
 * The most a call can cost before it is made: every input token uncached, the whole output budget
 * spent, at the priority multiplier. The cap is checked against this, before the call.
 */
export function worstCaseUsd(model: string, inputTokens: number, maxOutputTokens: number, atMs = Date.now()): number {
  const r = tierFor(ratesFor(model, atMs), inputTokens);
  return ((inputTokens / 1e6) * Math.max(r.input, r.cacheWrite ?? 0) + (maxOutputTokens / 1e6) * r.output) * 1.8;
}

/** Input tokens a request will count for, roughly: four characters a token. */
export function estimateTokens(...texts: string[]): number {
  let chars = 0;
  for (const t of texts) chars += t.length;
  return Math.ceil(chars / 4);
}
