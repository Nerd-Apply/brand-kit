# How nerd-apply-brand-components is laid out

This repo follows the one layout every Nerd Apply repo has: Nerd-Apply/nerdapply_shared
`ARCHITECTURE.md` (the folders) and `codebase/STANDARD.md` (the code inside them). CI checks the
layout with `nd-layout` and the code rules with `nd-guard`.

Write below what is particular to this repo: its frontends under `apps/`, its packages, its jobs,
and any extra top-level folder with the ruling that allows it (`guards.config.json` `layout.allow`).
