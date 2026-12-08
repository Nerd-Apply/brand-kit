// shelf.mjs: the home page's template books and the sample pictures they are drawn with.
//
// The template books are guides' survey designs (packages/survey/themes: Bold, Modern and Classic), filled as Nerd
// University's sample exactly as authored. guides builds them itself (`pnpm --filter @og/survey template -- <vN>
// <dir>`, which writes every page as a picture and changes nothing in guides); this runs that build into a scratch
// folder and copies the result to examples/public/books/ (ignored, never committed), where examples/index.html reads it:
//
//   books/shelf.json             { college, version, books: [{ id, name, about, pages }], pictures: [{ file, about }] }
//   books/<design>/<n>.jpg       page n+1 of the design
//   books/pictures/<file>        the designs' own sample pictures (guides' nu-* files, made with Gemini), with what
//                                guides' CREDITS.txt says of each
//
//   GUIDES_DIR      guides' checkout, default ../guides beside this repo
//   SHELF_VERSION   the template version, default v3 (guides ruling DS2: the newest)
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const guides = resolve(process.env.GUIDES_DIR ?? join(root, '..', 'guides'));
const version = process.env.SHELF_VERSION ?? 'v3';
const out = join(root, 'examples', 'public', 'books');
const themes = join(guides, 'packages', 'survey', 'themes');
if (!existsSync(themes)) {
  console.error(`shelf: no guides checkout at ${guides} (set GUIDES_DIR)`);
  process.exit(1);
}

const scratch = mkdtempSync(join(tmpdir(), 'shelf-'));
try {
  execFileSync('pnpm', ['--filter', '@og/survey', 'template', '--', version, scratch], { cwd: guides, stdio: 'inherit' });
  const surveys = join(scratch, 'surveys');
  const id = readdirSync(surveys).find((d) => !d.startsWith('_'));
  const manifest = JSON.parse(readFileSync(join(surveys, id, 'manifest.json'), 'utf8'));

  rmSync(out, { recursive: true, force: true });
  const books = [];
  for (const d of manifest.designs) {
    mkdirSync(join(out, d.theme), { recursive: true });
    const pages = [...d.pages].sort((a, b) => a.n - b.n);
    for (const p of pages) cpSync(join(scratch, p.file), join(out, d.theme, `${p.n - 1}.jpg`));
    const about = JSON.parse(readFileSync(join(themes, d.theme, version, 'about.json'), 'utf8')).about ?? d.name;
    books.push({ id: d.theme, name: d.name, about, pages: pages.length });
    console.log(`shelf: ${d.name}, ${pages.length} pages`);
  }

  /* The sample pictures: guides' nu-* files, which the designs name and CREDITS.txt describes. */
  const credits = readFileSync(join(themes, 'assets', 'v1', 'CREDITS.txt'), 'utf8');
  const pictures = [];
  mkdirSync(join(out, 'pictures'), { recursive: true });
  for (const line of credits.split('\n')) {
    const m = /^(nu-[a-z0-9-]+\.(?:jpg|png)): (.*)$/.exec(line);
    if (!m) continue;
    cpSync(join(themes, 'assets', 'v1', m[1]), join(out, 'pictures', m[1]));
    pictures.push({ file: m[1], about: m[2].split(';')[0] });
  }
  console.log(`shelf: ${pictures.length} sample pictures`);

  writeFileSync(join(out, 'shelf.json'), `${JSON.stringify({ college: manifest.college, version, books, pictures }, null, 1)}\n`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
