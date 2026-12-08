/**
 * build-css.mjs: src/css -> dist.
 *   dist/brand.css        tokens + brand classes, one stylesheet.
 *   dist/base.css         opt-in html/body defaults.
 *   dist/book-viewer.css  the viewer's room and bar (needs brand.css for the pills).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const read = (p) => readFileSync(path.join(root, p), 'utf8');
mkdirSync(dist, { recursive: true });
writeFileSync(path.join(dist, 'brand.css'), `${read('dist/tokens.css')}\n${read('src/css/brand.css')}`);
writeFileSync(path.join(dist, 'base.css'), read('src/css/base.css'));
writeFileSync(path.join(dist, 'book-viewer.css'), read('src/css/book-viewer.css'));
console.log('css: dist/brand.css, dist/base.css, dist/book-viewer.css');
