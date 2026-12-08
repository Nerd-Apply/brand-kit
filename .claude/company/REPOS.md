# Nerd Apply: the repos and how they connect

Kept in Nerd-Apply/nerdapply_shared `repo-kit/files/.claude/company/REPOS.md` and copied into each
repo by the repo kit. Update it there when a repo starts, moves or retires. All repos are private,
in the GitHub org Nerd-Apply. As of 5 Nov 2026.

## Live, in daily use

| Repo | What it is | Data it owns |
|---|---|---|
| `nerdapply-pipeline` | The board: every school from first touch to delivered guides and renewal, the shipping desk, and the GitHub repo provisioner. Web on Vercel, workers on AWS Lambda. | Postgres RDS `nerdapply-pipeline`; S3 `nerdapply-pipeline-docs` |
| `nerdapply-agent-platform` | The company brain. Reads Gmail, Grain, Google Calendar and Slack for everyone. Production for the whole company: read-only from every other repo. | MongoDB; the knowledge base |
| `nerdapply-shared` | The standard every repo follows: `REPO-RULES.md`, `codebase/STANDARD.md`, `nd-guard`, `nd-design`, the brand tokens, the repo kit and these agent rules. Edit here, never in a consuming repo. GitHub name `nerdapply_shared`. | None |
| `NerdApply_Infra_AWS` | The one door for AWS and for company databases (Nico, 5 Nov 2026). Every other repo has no Terraform and no schema. | Product database and internal database under `db/<name>/`. Terraform under `terraform/` |
| `College-and-Career-Readiness-Report` (CCRR) | The current guide and sample maker. Makes the sample booklets in every outbound box, prints them and runs the old desk tools. Default branch `master`. | S3 `nerdapply-person-report`: `pipeline/` (school runs), `runs/` (person runs with step times and AI cost), `print/jobs/` (printer jobs), `pdfs/` |
| `opportunity-guide` | The rebuild of the guides platform: one kit model for colleges and high schools, an API and a dashboard. Not making real boxes yet; the old maker serves until a pilot proves it. | Its own Postgres; S3 `nerdapply-person-report/yield-lab/og-dev/` (test runs) |
| `BackendRepository` | The main Nerd Apply app's backend, including the secure upload portal (`src/services/secure-upload/`). | S3 `nerdapply-private-docs` and `nerdapply-slate-intake` (portal uploads) |
| `NerdApplyUi-12642251` | The main Nerd Apply app's front end, including the upload page (`pages/secure-upload/`). | None |

## Copies made 21 Oct 2026 (not where the live code runs yet)

| Repo | Copied from | Live code still in |
|---|---|---|
| `generate-reports-LLM-Pipeline` | `opportunity-guide` main, full history | `opportunity-guide` |
| `portal-uploader` | The portal's files in `BackendRepository` and `NerdApplyUi-12642251` | Those two repos |

A fix made in a copy does not reach production. Make it where the live code runs until the copy
becomes the home, and record that move in a ruling.

## How they connect

- The brain reads mail, calls and calendars. The board reads the brain, never writes it.
- The board reads CCRR's runs and printer jobs from S3, FedEx through the shipping desk, and portal
  uploads from both upload buckets. It never calls CCRR's write paths.
- `nerdapply-shared` feeds every repo: CI checks it out with a read-only deploy key (Depot secret
  `NERDAPPLY_SHARED_DEPLOY_KEY`), and the repo kit plants its files in new repos.
- AWS and company databases have one home, `NerdApply_Infra_AWS`. Terraform is under `terraform/`.
  The product database and the internal database are under `db/<name>/`.

## Others

`AWS-Infrastructure`, `Opportunity-Guide-Marketing`, `nacac26-led-wall`, `snippets`, the dashboards
and the older one-off repos. Read a repo's README before assuming it is live.

`AWS-Infrastructure` is an older repo. It is not the home for AWS. New infrastructure goes in
`NerdApply_Infra_AWS`.
