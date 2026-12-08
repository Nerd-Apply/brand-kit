/**
 * check-nerd-university.mjs: every picture and font of Nerd University, the default college, says where it came from.
 * nerd-university/manifest.json has one entry per file under nerd-university/assets/ ({ file, role, source }), and
 * every entry names a file that exists. A file added without an entry, or an entry left behind, fails the check.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = new URL('../nerd-university/', import.meta.url).pathname;
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));

const files = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '.DS_Store') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else files.push(relative(root, p).split(sep).join('/'));
  }
})(join(root, 'assets'));

const problems = [];
const count = new Map();
for (const a of manifest.assets) {
  if (typeof a.file !== 'string' || typeof a.source !== 'string' || !a.source || !(a.role === null || typeof a.role === 'string')) {
    problems.push(`entry ${JSON.stringify(a)}: needs file, source and role (a string or null)`);
    continue;
  }
  count.set(a.file, (count.get(a.file) ?? 0) + 1);
  if (!existsSync(join(root, a.file))) problems.push(`${a.file}: in the manifest, and no such file`);
}
for (const f of files) {
  const n = count.get(f) ?? 0;
  if (n !== 1) problems.push(`${f}: ${n} manifest entries, needs exactly one`);
}

if (problems.length) {
  console.error(`nerd-university/manifest.json is wrong:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`nerd-university: ${files.length} asset files, one manifest entry each.`);
