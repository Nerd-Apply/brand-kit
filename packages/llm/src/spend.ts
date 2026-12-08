// Managed by nerdapply-shared (repo-kit/files/packages/llm/src/spend.ts). Do not edit it in this
// repo. Change it in nerdapply-shared, and the daily sweep brings the new copy here by pull request.
//
// The monthly cap and the meter. Every model call is checked against the cap BEFORE it is made,
// and every response that comes back is metered, even one that fails later checks, because it was
// billed. The door keeps no table of its own. The repo hands in two hooks: `meter` writes one
// record where the repo keeps spend, and `monthToDateUsd` reads the month so far back.
//
// The check compares month-to-date spend plus the call's worst case with the limit. Workers running
// at once can each pass before either records, so the cap can be overshot by at most (workers x one
// call's worst case). That bound is why the worst case, not the expected cost, is checked.
//
// The kernel is imported by relative path, not by package name. Each repo names its packages its
// own way, and this file must be the same in every repo. The kit plants packages/kernel beside
// packages/llm, so the relative path is the same everywhere.
import { envNumber } from "../../kernel/src/env.ts";
import type { Priced, Usage } from "./price.ts";

/** One billed response, as the repo's meter receives it. */
export interface MeterRecord {
  at: Date;
  model: string;
  /** What the call is for. Decides how close to the cap it may still run (pauseAt). */
  purpose: string;
  /** What kind of call, for logs and reports ("classify", "brief"). Never the text. */
  label: string;
  tokensIn: number;
  tokensOut: number;
  usd: number;
  usage: Usage;
}

/** What the repo supplies so the door can cap and meter without a table of its own. */
export interface SpendHooks {
  /** Records one billed response where the repo keeps spend. Called once per response. */
  meter(record: MeterRecord): Promise<void> | void;
  /** Dollars spent so far in the UTC month `now` falls in. */
  monthToDateUsd(now: Date): Promise<number> | number;
  /** The repo's monthly cap in dollars. LLM_SPEND_CAP_USD may lower it, never raise it. */
  capUsd: number;
  /**
   * The fraction of the cap at which a purpose stops, so the least urgent work pauses first.
   * A purpose not listed runs to the full cap.
   */
  pauseAt?: Readonly<Record<string, number>>;
}

export class SpendCapError extends Error {
  constructor(
    readonly purpose: string,
    readonly mtdUsd: number,
    readonly limitUsd: number,
    readonly worstCaseUsd: number,
  ) {
    super(
      `spend cap: ${purpose} paused at $${limitUsd.toFixed(2)} this month ` +
        `(month to date $${mtdUsd.toFixed(4)}, this call up to $${worstCaseUsd.toFixed(4)})`,
    );
    this.name = "SpendCapError";
  }
}

/** The cap in force: the repo's cap, lowered by LLM_SPEND_CAP_USD when that is set lower. */
export function effectiveCapUsd(capUsd: number): number {
  if (!Number.isFinite(capUsd) || capUsd < 0) throw new Error("the spend cap must be a number of dollars, 0 or more");
  const lowered = envNumber("LLM_SPEND_CAP_USD");
  return lowered !== undefined && lowered >= 0 ? Math.min(lowered, capUsd) : capUsd;
}

/** The dollars at which a purpose stops this month. */
export function limitFor(hooks: Pick<SpendHooks, "capUsd" | "pauseAt">, purpose: string): number {
  const fraction = hooks.pauseAt?.[purpose] ?? 1;
  return effectiveCapUsd(hooks.capUsd) * Math.min(Math.max(fraction, 0), 1);
}

/** Throws SpendCapError when this call could take the month past its purpose's limit. */
export async function checkCap(
  hooks: SpendHooks,
  input: { purpose: string; worstCaseUsd: number; now: Date },
): Promise<{ mtdUsd: number; limitUsd: number }> {
  const limitUsd = limitFor(hooks, input.purpose);
  const mtdUsd = await hooks.monthToDateUsd(input.now);
  if (mtdUsd + input.worstCaseUsd > limitUsd) throw new SpendCapError(input.purpose, mtdUsd, limitUsd, input.worstCaseUsd);
  return { mtdUsd, limitUsd };
}

/** Hands one billed response to the repo's meter. */
export async function meterResponse(
  hooks: SpendHooks,
  input: { model: string; purpose: string; label: string; usage: Usage; priced: Priced; now: Date },
): Promise<void> {
  await hooks.meter({
    at: input.now,
    model: input.model,
    purpose: input.purpose,
    label: input.label,
    tokensIn: input.priced.tokensIn,
    tokensOut: input.priced.tokensOut,
    usd: input.priced.usd,
    usage: input.usage,
  });
}

/** "2026-10" (UTC), for a meter that keeps spend by month. */
export function monthOf(now: Date): string {
  return now.toISOString().slice(0, 7);
}

/** Spend kept in memory: for tests and dry runs. */
export function memorySpend(opts: { capUsd: number; startUsd?: number; pauseAt?: Record<string, number> }): SpendHooks & {
  records: MeterRecord[];
} {
  const records: MeterRecord[] = [];
  return {
    records,
    capUsd: opts.capUsd,
    ...(opts.pauseAt ? { pauseAt: opts.pauseAt } : {}),
    meter(r) {
      records.push(r);
    },
    monthToDateUsd(now) {
      const m = monthOf(now);
      return (opts.startUsd ?? 0) + records.filter((r) => monthOf(r.at) === m).reduce((s, r) => s + r.usd, 0);
    },
  };
}
