/**
 * check-dist.mjs: fails if dist/ is not what `pnpm build` makes from the source.
 * dist/ is committed (consumers install this repo straight from git and do not
 * build it), so a source edit without a rebuild would ship stale code.
 */
import { execSync } from 'node:child_process';

execSync('pnpm build', { stdio: 'inherit' });
const changed = execSync('git status --porcelain -- dist', { encoding: 'utf8' }).trim();
if (changed) {
  console.error(`dist/ is stale. Run pnpm build and commit:\n${changed}`);
  process.exit(1);
}
console.log('dist/ matches the source.');
