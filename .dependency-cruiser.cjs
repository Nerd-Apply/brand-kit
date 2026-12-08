/**
 * Imports point only down (nerdapply-shared ARCHITECTURE.md, codebase/STANDARD.md §2). Planted by
 * the repo kit; the base CI runs it once the repo has a package.json.
 *
 * Inside a frontend, high to low:
 *   apps/<app>/app/            pages: put pieces together
 *   apps/<app>/features/<a>/   one slice per part of the product; never imports another slice
 *   apps/<app>/shared/<e>/     engines two or more slices use
 *   apps/<app>/components/ds/  house bricks
 *   apps/<app>/components/ui/  raw parts, used only by components/ds
 *   apps/<app>/lib/            the app's doors
 * Then packages/: domain packages, then db, then contracts and kernel (leaves).
 * apps/, workers/ and scripts/ are entry points: nothing in packages/ imports them, and one
 * frontend never imports another.
 *
 * Managed by the repo kit: never edit it in a repo. A repo adds to it in
 * .dependency-cruiser.local.cjs, which this file merges in when it exists. The local file may only
 * add, never remove a rule:
 *   module.exports = {
 *     exclude: [{ rule: "no-cycles", path: "^packages/legacy/src/lifted/", why: "K44: kept byte for byte" }],
 *     forbidden: [{ name: "our-own-rule", severity: "error", from: {...}, to: {...} }],
 *   };
 * An exclusion stops a named rule from reporting imports made by files under `path`. Every one
 * names the ruling that allows it in `why`. A new rule may not reuse a name already taken.
 */
// Built-in modules come through process.getBuiltinModule, not require(), so the kit's lint passes.
const { existsSync } = process.getBuiltinModule("node:fs");
const { join } = process.getBuiltinModule("node:path");
const { createRequire } = process.getBuiltinModule("node:module");

const APP = "^apps/([^/]+)/";

const config = {
  forbidden: [
    {
      name: "packages-never-import-entry-points",
      comment: "Nothing in packages/ imports a frontend, a worker or a script.",
      severity: "error",
      from: { path: "^packages/" },
      to: { path: "^(apps|workers|scripts)/" },
    },
    {
      name: "apps-stay-apart",
      comment: "One frontend never imports another; shared code goes in packages/.",
      severity: "error",
      from: { path: APP },
      to: { path: "^apps/", pathNot: "^apps/$1/" },
    },
    {
      name: "nothing-imports-pages",
      comment: "Only pages import pages.",
      severity: "error",
      from: { path: `${APP}(features|shared|components|lib)/` },
      to: { path: "^apps/$1/app/" },
    },
    {
      name: "slices-stay-apart",
      comment: "A feature never imports another feature. What two features use moves to shared/.",
      severity: "error",
      from: { path: `${APP}features/([^/]+)/` },
      to: { path: "^apps/$1/features/", pathNot: "^apps/$1/features/$2/" },
    },
    {
      name: "shared-stays-below-features",
      comment: "shared/ never imports a feature.",
      severity: "error",
      from: { path: `${APP}shared/` },
      to: { path: "^apps/$1/features/" },
    },
    {
      name: "bricks-stay-low",
      comment: "components/ and lib/ never import features or shared engines.",
      severity: "error",
      from: { path: `${APP}(components|lib)/` },
      to: { path: "^apps/$1/(features|shared)/" },
    },
    {
      name: "raw-parts-only-through-ds",
      comment: "Only components/ds/ uses components/ui/.",
      severity: "error",
      from: { path: `${APP}(app|features|shared|lib)/` },
      to: { path: "^apps/$1/components/ui/" },
    },
    {
      name: "lib-is-the-floor",
      comment: "lib/ (the app's doors) imports no components.",
      severity: "error",
      from: { path: `${APP}lib/` },
      to: { path: "^apps/$1/components/" },
    },
    {
      name: "contracts-and-kernel-are-leaves",
      comment: "packages/contracts and packages/kernel import no other package of ours.",
      severity: "error",
      from: { path: "^packages/(contracts|kernel)/" },
      to: { path: "^packages/", pathNot: "^packages/(contracts|kernel)/" },
    },
    {
      name: "db-stays-low",
      comment: "packages/db imports only contracts and kernel.",
      severity: "error",
      from: { path: "^packages/db/" },
      to: { path: "^packages/", pathNot: "^packages/(db|contracts|kernel)/" },
    },
    {
      name: "no-cycles",
      comment: "No import loops.",
      severity: "error",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(node_modules|\\.next|dist|generated)/" },
    tsPreCompilationDeps: true,
  },
};

/** A ruling id, like TM29 or K44. */
const RULING = /\b[A-Z]{1,4}\d+\b/;

/** Merge a repo's .dependency-cruiser.local.cjs into the base. Throws on anything but an addition. */
function addLocal(base, local) {
  const fail = (msg) => {
    throw new Error(`.dependency-cruiser.local.cjs: ${msg}`);
  };
  for (const key of Object.keys(local)) if (!["exclude", "forbidden"].includes(key)) fail(`"${key}" is not allowed; only exclude and forbidden`);
  const byName = new Map(base.forbidden.map((r) => [r.name, r]));
  for (const ex of local.exclude ?? []) {
    const rule = byName.get(ex.rule);
    if (!rule) fail(`exclude names no rule "${ex.rule}"`);
    if (typeof ex.path !== "string" || !ex.path) fail(`an exclusion from ${ex.rule} needs a path`);
    if (typeof ex.why !== "string" || !RULING.test(ex.why)) fail(`the exclusion of ${ex.path} from ${ex.rule} needs a why naming its ruling`);
    const before = rule.from.pathNot;
    rule.from = { ...rule.from, pathNot: before ? `(?:${before})|(?:${ex.path})` : ex.path };
  }
  for (const r of local.forbidden ?? []) {
    if (!r || typeof r.name !== "string" || !r.name) fail("every added rule needs a name");
    if (byName.has(r.name)) fail(`a rule named "${r.name}" already exists; a local rule only adds`);
    byName.set(r.name, r);
    base.forbidden.push(r);
  }
  return base;
}

const LOCAL = join(__dirname, ".dependency-cruiser.local.cjs");
module.exports = existsSync(LOCAL) ? addLocal(config, createRequire(__filename)(LOCAL)) : config;
