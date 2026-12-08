# Decisions

Every ruling for nerd-apply-brand-components, newest at the end. Each one names who made it and the date, quotes the
words that settled it when there are some, and says what it replaces. The later merged ruling wins.

## Setup

- **D1. This repo follows the Nerd Apply standard.** The repo kit (Nerd-Apply/nerdapply_shared
  `repo-kit/`, nerdapply-pipeline DECISIONS TM23) set it up: work goes branch, `dev`, `main`; Depot
  CI runs `ci / check` on every push; GitHub's rulesets enforce both.

## The one home for Nerd Apply's design

- **D2. brand-kit is the canonical source of every Nerd Apply design asset and reusable component** (Theo, 7 Dec
  2026: "for now just collect and make this brand kit the canonical source of all design assets, and reusable
  components"). What other repos hold is collected here first, and those repos are not changed while it is
  collected: each switches to the kit when it is next worked on. A school's brand is never Nerd Apply's design and
  stays out (Nerd University, the default college, is the one exception, in `nerd-university/`).
  - Collected 7 Dec 2026: the marks (`assets/README.md` names each file's source), the people picker and the
    marketing layer (`src/css/brand.css`, from the copies of this file in the Opportunity Viewer and HighSchoolReports).
  - Already the same as the kit: the website's 36 `v2-*` colours (`NerdApply_Website_Frontend/styles/v2-tokens.css`).
  - Still separate, not merged: `nerdapply_shared/tokens` (`--nd-*`, the board's blue #2463eb and greys);
    see D3.

- **D3. The kit's colours and nerdapply_shared's colours both stay, flagged for the company to settle** (Theo, 7 Dec
  2026: "Just have both and flag this as a situation that the company internally needs to address"). `nerdapply_shared/tokens`
  (`--nd-*`: the same blue #2463eb, different names, greys and inks) is kept as copied in `tokens/unreconciled/` and shown on
  the home page under Colours. Nothing is merged or renamed until the company decides which colours win. Sales_CRM's
  tokens are not taken into the kit (Theo, 7 Dec 2026: "don't use anything from the sales crm").
