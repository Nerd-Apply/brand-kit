# Nerd Apply: the rules every agent follows, in every repo

Kept in Nerd-Apply/nerdapply_shared `repo-kit/files/.claude/company/RULES.md` and copied into each
repo by the repo kit (nerdapply-pipeline DECISIONS TM23). Do not edit the copy in a repo: change it
in nerdapply-shared, and the daily sweep opens a pull request in every repo with the new version.
A repo's own `CLAUDE.md` adds its rules on top. Where they clash, the repo's `docs/DECISIONS.md`
says which wins.

## How work lands

- **Push to `dev`; `main` only by a release pull request.** Push straight to `dev`, or to your own
  branch and merge it in. CI runs on every push. `main` is production: it only takes a pull request
  from `dev`, opened by a maintainer (Nico `nicoberlingeri03`, Kevin `ChennyToo`, Jake
  `jpresent-nerdapply`), with CI green. GitHub enforces it (nerdapply-shared `REPO-RULES.md`,
  nerdapply-pipeline DECISIONS TM24).
- CI is Depot (`.depot/workflows/`), never GitHub Actions.
- Conventional commits. Stage files by name, never `git add -A`, because several sessions may share
  a checkout. Commits written with Claude end with its `Co-Authored-By` line.
- Say big calls at the top of the pull request: a new vendor or model, a stopgap, new
  infrastructure, cut scope, anything that changes what a customer sees. A stopgap carries its
  removal date.
- **Rulings live in `docs/DECISIONS.md`.** Anyone makes one by merged pull request. It names who and
  the date, quotes the words that settled it, and says what it replaces. Never silently contradict
  one: change it in the same pull request as the code.

## When someone asks for something, find the need under it

Most people asking run departments. They know how the work should go, not how software should be
shaped. A request usually names a solution. Before building new or changed behaviour (a rule, a
page, an alert, an automation, anything that sends or spends), use the `find-the-need` skill:

1. Ask why. What happened? What do they do today instead?
2. Ask for the rule, not the example. What starts it, what ends it, the exceptions, who acts.
3. Check it against `docs/DECISIONS.md` and the code. Name a clash with the ruling's id.
4. Show what it would do on real data, read only, before building.
5. Offer the better option when the ask treats a symptom. Recommend one.
6. Ask one to three questions at a time, each with your recommended answer. Decide technical
   choices yourself and say so in a line.
7. Write the rule down in `docs/DECISIONS.md` before building, in the same pull request.

Push back once, and well. Then build it their way and record that it was their call. Small things
need no interview: a typo, a wording change, an obvious bug.

## Never

- **Secrets never appear** in a terminal, a log, a commit, a pull request, a screenshot or a chat,
  not even a prefix. Values live in AWS Secrets Manager or the host's env; names only in
  `.env.example`. Never commit `.env*`.
- **Logs carry ids and counts.** Never a person's contact details, never student data.
- **Nothing sends on its own** to anyone outside the company (email, message, calendar, CRM write,
  webhook) without a ruling that names it. People send, after reading what was drafted.
- **Nothing that ships pretends to work.** Not built means visibly marked not built.
- **Production systems of another repo are read-only** from yours: the brain
  (nerdapply-agent-platform), the guides product, the board's database. Change them in their own
  repo, with tests and a rollback note.
- **AWS: one CLI process at a time.** Terraform: plan, read the plan, apply only what you meant.
  That work happens in `NerdApply_Infra_AWS`, the one home for AWS and for company databases.

## How we build

- **Fix the capability, not the example.** When one case exposes a gap, fix what would have caught
  every case like it.
- **Every repo has the same layout** (nerdapply-shared `ARCHITECTURE.md`): every frontend in its
  own `apps/<app>/` folder with its own design, shared code in `packages/`, jobs in `workers/`,
  scripts in `scripts/`. Inside an app, code follows `codebase/STANDARD.md`. Nothing else sits at
  the top of a repo without a ruling.
- **AWS and company databases have one door** (Nico, 5 Nov 2026). Terraform and every database
  schema live only in `NerdApply_Infra_AWS`: Terraform under `terraform/`, the product database
  and the internal database under `db/<name>/`. Every other repo keeps the shared doors
  (`packages/kernel`, `packages/db/src`, `packages/llm`) and owns no AWS infrastructure, no AWS
  SDK or service calls outside that kernel door, and no schema or migrations. `codebase/ci/aws.mjs`
  fails CI when it finds them.
- **Postgres is the database.** One door each for the database, secrets, env, logging, S3, every
  outside API and AI calls (nerdapply-shared `codebase/STANDARD.md` §4). `nd-guard` checks it in CI.
- **Models: Gemini 3.8 Flash on Vertex** (`gemini-3.8-flash`, project `collegeadmit-auth`). Never
  Gemini 3.1 Pro. Another model only after it wins a head-to-head on the eval set, each side run at
  least twice.
- **Model spend is capped.** Keep test calls small. Never loop a model over real data without a
  dry-run count first.
- **Design goes through `nd-design`** (nerdapply-shared `design/`), never the DesignSync tool. Brand
  colours and type come from nerdapply-shared `tokens/`.

## Writing

Plain copy, for people and in the product. One idea per sentence, said the way a person would. No em
dashes, no colon reveals, no triads, no fragments for punch. Lead with the answer.
