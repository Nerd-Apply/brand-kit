#!/usr/bin/env node
/**
 * brand-kit copy-assets <public-dir>
 *
 * Copies what the browser fetches at run time into a site's public folder:
 *   <public>/vendor/pdfium.mjs, pdfium.wasm   the PDF engine the book viewer loads
 *   <public>/brand/one-line-logo.png           the wordmark <Chrome> shows
 *
 * Run it before dev and build (a "predev"/"prebuild" script). No network.
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = path.resolve(here, '..');
const [cmd, dir] = process.argv.slice(2);

if (cmd !== 'copy-assets' || !dir) {
  console.error('usage: brand-kit copy-assets <public-dir>');
  process.exit(1);
}

const out = path.resolve(dir);
const pdfium = path.dirname(createRequire(path.join(pkg, 'package.json')).resolve('@hyzyla/pdfium'));
mkdirSync(path.join(out, 'vendor'), { recursive: true });
mkdirSync(path.join(out, 'brand'), { recursive: true });
copyFileSync(path.join(pdfium, 'index.esm.browser.js'), path.join(out, 'vendor', 'pdfium.mjs'));
copyFileSync(path.join(pdfium, 'pdfium.wasm'), path.join(out, 'vendor', 'pdfium.wasm'));
copyFileSync(path.join(pkg, 'assets', 'one-line-logo.png'), path.join(out, 'brand', 'one-line-logo.png'));
console.log(`brand-kit: copied pdfium and the wordmark into ${out}`);
