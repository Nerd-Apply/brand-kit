# packages/llm

The AI door. Every model call goes through here, is checked against the monthly cap first, and is
metered. Gemini 3.8 Flash on Vertex (`gemini-3.8-flash`, project `collegeadmit-auth`). Never Gemini
3.1 Pro.

**`src/model.ts`, `src/vertex.ts`, `src/spend.ts` and `src/price.ts` are shared code**, the same in
every Nerd Apply repo. They are kept in nerdapply-shared `repo-kit/files/packages/llm/src/`, and the
daily sweep keeps them identical by pull request. Never edit them here. Change them in
nerdapply-shared, with a test.

| File | What it does |
|---|---|
| `src/model.ts` | `generate(deps, request)`: the one function every call goes through. It picks the model, checks the cap before every try, waits out a 429 or 5xx, and meters every response. `callStructured` (a zod schema in, a checked object out) and `callText` are built on it. |
| `src/vertex.ts` | `createVertexClient()` or `vertexClientFromSecret(secretId)`: the Vertex client, from a service-account key. Project `VERTEX_PROJECT`, else collegeadmit-auth. |
| `src/spend.ts` | The cap and the meter hooks. `memorySpend()` for tests and dry runs. |
| `src/price.ts` | The rate card: tokens to dollars. An unknown model is priced high, never at zero. |

**What the repo supplies** (`deps.spend`), so the door depends on none of its tables:

```ts
const spend: SpendHooks = {
  capUsd: 1000,                                  // the repo's monthly cap
  pauseAt: { improver: 0.9 },                    // optional: a purpose that stops early
  meter: (r) => addSpendRow(db, r),              // one record per billed response
  monthToDateUsd: (now) => monthSpend(db, now),  // read back for the cap check
};
const client = await vertexClientFromSecret("<repo>/vertex-sa-key");
const out = await callStructured({ client, spend }, { purpose, label, system, prompt, schema });
```

`LLM_SPEND_CAP_USD` may lower the cap for a test budget, never raise it. `LLM_MODEL` picks another
model only after it has won a head-to-head on the repo's eval set.

**The repo's own:** `package.json` (your package name; the pipeline's is `@pipeline/llm`), and
the prompts, judges and agents, which sit beside the shared files and call `generate()`.
