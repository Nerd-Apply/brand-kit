// Managed by nerdapply-shared (repo-kit/files/packages/db/src/orm.ts). Do not edit it in this repo.
// Change it in nerdapply-shared, and the daily sweep brings the new copy here by pull request.
//
// drizzle-orm, re-exported so every package uses the one copy installed in packages/db. Two copies
// in one process make SQL pieces from one unusable in the other, and pnpm installs two whenever two
// packages resolve its optional peers differently.
export * from "drizzle-orm";
export type { NodePgDatabase } from "drizzle-orm/node-postgres";
