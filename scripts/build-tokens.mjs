/**
 * build-tokens.mjs: tokens/tokens.json -> dist/tokens.css and dist/tailwind-preset.cjs.
 *
 * tokens.json is the one place a value is written. Everything else is generated:
 *
 *   dist/tokens.css          CSS custom properties, `--na-<group>-<name>`, plus the
 *                            short semantic names brand.css and the viewers already
 *                            use (`--na-ink`, `--na-blue`, `--na-line` ...).
 *   dist/tailwind-preset.cjs a Tailwind 3 preset whose class names are the website's
 *                            `v2-*` names exactly (bg-v2-brand-500, text-v2-sm,
 *                            rounded-v2-3xl ...), so the website can swap its mirror
 *                            in tailwind.config.js for this preset without touching
 *                            a single className.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tokens = JSON.parse(readFileSync(path.join(root, 'tokens/tokens.json'), 'utf8'));
const out = path.join(root, 'dist');
/* The build starts from nothing, so a chunk a rename left behind cannot ship. */
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

/** Every leaf as [path[], token], in file order. */
function leaves(node, trail = []) {
  if (node && typeof node === 'object' && 'value' in node) return [[trail, node]];
  return Object.entries(node ?? {})
    .filter(([k]) => !k.startsWith('$'))
    .flatMap(([k, v]) => leaves(v, [...trail, k]));
}

const all = leaves(tokens);
const cssName = (trail) => `--na-${trail[0] === 'color' ? trail.slice(1).join('-') : trail.join('-')}`;
const get = (dotted) => {
  const hit = all.find(([t]) => t.join('.') === dotted);
  if (!hit) throw new Error(`tokens.json has no ${dotted}`);
  return hit;
};
const ref = (dotted) => `var(${cssName(get(dotted)[0])})`;

/* The short names. Each one is an alias of a token, never a second value. */
const SEMANTIC = {
  '--na-ink': 'color.gray.900',
  '--na-ink-2': 'color.gray.600',
  '--na-ink-3': 'color.gray.500',
  '--na-ink-4': 'color.gray.400',
  '--na-ink-disabled': 'color.gray.350',
  '--na-blue': 'color.brand.500',
  '--na-blue-hover': 'color.brand.hover',
  '--na-blue-deep': 'color.brand.deep',
  '--na-blue-tint': 'color.brand.tint',
  '--na-blue-wash': 'color.brand.wash',
  '--na-grey-50': 'color.gray.50',
  '--na-grey-100': 'color.gray.100',
  '--na-grey-200': 'color.gray.200',
  '--na-line': 'color.gray.200',
  '--na-line-2': 'color.gray.300',
  '--na-font-sans': 'font.sans',
  '--na-font-serif': 'font.serif',
  '--na-radius-card': 'radius.3xl',
  '--na-radius-pill': 'radius.full',
  '--na-focus': 'shadow.focus',
};

const head = `/* GENERATED from tokens/tokens.json by scripts/build-tokens.mjs. Do not edit; edit tokens.json. */\n`;
const css = [
  head,
  ':root {',
  ...all.flatMap(([t, tok]) => [
    `  ${cssName(t)}: ${tok.value};${tok.description ? ` /* ${tok.description} */` : ''}`,
    ...(tok.lineHeight ? [`  ${cssName(t)}-lh: ${tok.lineHeight};`] : []),
  ]),
  '',
  '  /* short names (aliases, not values) */',
  /* A short name that is already the token's own name (the fonts) is skipped: `--x: var(--x)` is a cycle, which CSS
     treats as unset, and would take the token's value away with it. */
  ...Object.entries(SEMANTIC)
    .filter(([name, dotted]) => ref(dotted) !== `var(${name})`)
    .map(([name, dotted]) => `  ${name}: ${ref(dotted)};`),
  '}',
  '',
].join('\n');
writeFileSync(path.join(out, 'tokens.css'), css);

/* ---- Tailwind preset, in the website's v2-* vocabulary ------------------- */

/* The website named a few status shades by role, not by step. Keep its names. */
const WEBSITE_STATUS_NAMES = {
  'success.500': 'success',
  'success.400': 'success-light',
  'success.700': 'success-dark',
  'warning.500': 'warning',
  'warning.600': 'warning-dark',
  'error.500': 'error',
};

const colors = {};
for (const [t, tok] of all.filter(([t]) => t[0] === 'color')) {
  const rest = t.slice(1).join('.');
  const key = WEBSITE_STATUS_NAMES[rest] ?? t.slice(1).join('-');
  colors[`v2-${key}`] = tok.value;
}
const group = (name) =>
  Object.fromEntries(all.filter(([t]) => t[0] === name).map(([t, tok]) => [`v2-${t.slice(1).join('-')}`, tok.value]));

const preset = {
  theme: {
    extend: {
      colors,
      fontSize: Object.fromEntries(
        all.filter(([t]) => t[0] === 'text').map(([t, tok]) => [`v2-${t[1]}`, [tok.value, { lineHeight: tok.lineHeight }]]),
      ),
      spacing: group('space'),
      borderRadius: group('radius'),
      boxShadow: group('shadow'),
      fontFamily: {
        sans: [tokens.font.sans.value],
        display: [tokens.font.serif.value],
      },
    },
  },
};
writeFileSync(
  path.join(out, 'tailwind-preset.cjs'),
  `${head.replace('/*', '//').replace(' */', '')}module.exports = ${JSON.stringify(preset, null, 2)};\n`,
);

console.log(`tokens: ${all.length} tokens -> dist/tokens.css, dist/tailwind-preset.cjs`);
