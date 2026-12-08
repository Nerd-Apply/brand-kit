# brand-kit

One brand kit for every Nerd Apply surface: one set of tokens, one button set, one book viewer. Point at this repo
instead of copying `brand.css`, `Flipbook.tsx` or a Tailwind mirror into another project.

| What                | Import                                                      | Source of truth                          |
| ------------------- | ----------------------------------------------------------- | ---------------------------------------- |
| Tokens (CSS vars)   | `@nerd-apply/brand-kit/tokens.css`                   | `tokens/tokens.json`                     |
| Brand classes       | `@nerd-apply/brand-kit/brand.css` (tokens included)  | `src/css/brand.css`                      |
| Page defaults       | `@nerd-apply/brand-kit/base.css` (opt-in html/body)  | `src/css/base.css`                       |
| Tailwind 3 preset   | `@nerd-apply/brand-kit/tailwind-preset`              | generated from `tokens.json`             |
| React components    | `@nerd-apply/brand-kit/react`                        | `src/react/`                             |
| Book viewer, no framework | `@nerd-apply/brand-kit/book-viewer` + `book-viewer.css` | `src/book-viewer/`, `src/css/book-viewer.css` |
| Figma               | `figma/README.md`                                           | `tokens/tokens.json` (Tokens Studio format) |

Nerd University, the fictional default college (content and pictures that fill anything a real college's kit cannot
supply), is in `nerd-university/` (`@nerd-apply/brand-kit/nerd-university/*`). Its rules are in
`nerd-university/README.md`; `pnpm check` holds every picture to `nerd-university/manifest.json`.

Where it came from: tokens and the button and card kit from `NerdApply_Website_Frontend` (`styles/v2-tokens.css`,
`app-v2/components/kit/`, `app-v2/DESIGN_INTENT.md`); the brand classes from the viewers' `brand.css` (measured on
nerdapply.com); the book viewer from `NerdApply_Sales_Demos/handoff/viewer-template/src/app/Flipbook.tsx`, whose turn
came from `nerdapply-report-lab/report/preview/booklet.ts`.

## Install

From git, pinned to a commit or tag. `dist/` is committed, so nothing builds on install.

```
pnpm add github:Nerd-Apply/brand-kit#<commit-or-tag>
```

The book viewer draws PDFs with PDFium in the browser; the engine is served from your public folder, not bundled.
Copy it (and the wordmark) before dev and build:

```json
"predev": "brand-kit copy-assets public",
"prebuild": "brand-kit copy-assets public"
```

That writes `public/vendor/pdfium.mjs`, `public/vendor/pdfium.wasm` and `public/brand/one-line-logo.png`.
Load the fonts once per page:
`https://fonts.googleapis.com/css2?family=Albert+Sans:wght@400;500;600&family=Libre+Baskerville:wght@400&display=swap`

## The book viewer

A PDF (or pictures) as a bound booklet: a spread on a wide screen, one leaf per view on a narrow one, turned by click,
arrow keys or the bar. It fills the box it is mounted in, so give that box a height.

React (Next app router: it is a client component):

```tsx
import '@nerd-apply/brand-kit/brand.css';
import '@nerd-apply/brand-kit/book-viewer.css';
import { BookViewer } from '@nerd-apply/brand-kit/react';

<div style={{ height: '100dvh' }}>
  <BookViewer source="/api/file/X3WCP26C7G" title="John Doe's Opportunity Guide" firstFolio={2} mode="spread" />
</div>
```

Plain HTML (no bundler; see `examples/index.html`):

```js
import { createBookViewer } from '@nerd-apply/brand-kit/book-viewer';
const book = createBookViewer(document.getElementById('book'), { source: '/guide.pdf', title: 'Guide', firstFolio: 2 });
// book.next(), book.prev(), book.turnTo(0), book.getState(), book.destroy()
```

Options that matter:

- `source`: a PDF URL, `pdfSource(url, { pdfium, library, leafWidth })`, `imageSource(urls)`, or your own
  `async () => ({ count, leaf: { width, height }, draw(n) => url })`. An app that already renders its pages (the
  reader on opportunityguide.org) passes its own source and keeps its loader.
- `mode`: `auto` (default; one leaf when the book is under `singleBelow`, 700px), `spread`, `single`.
- `firstFolio`: the number printed on leaf 2. The covers are named, not numbered.
- `backCover`: whether the last leaf is a back cover (default true); false numbers it like any page.
- `downloadUrl` / `downloadName`: the Download PDF link; `null` hides it. Defaults to the PDF URL.
- `controls`: `{ bar, cover, fullscreen, download, hint, arrows }`. All on by default but `arrows`, which puts a round
  arrow either side of the book in place of the bar's Back and Next.
- `start`: the leaf the book opens at (0, the default, is the front cover; 1 is the first spread).
- `keyboard`: `'window'` (default), `'visible'` (only while half the book is on screen, for a book further down a
  scrolling page), `'focus'`, or `false`.
- `decorate(page, index)`: add overlays to each leaf, such as link boxes. A click on a link in a leaf follows it.
- `labels`: every word the viewer prints, for another language or another voice.
- `onChange(state)`: index, total, label, mode, ready, error.

Try it: put a PDF at `examples/public/sample.pdf`, run `pnpm example`, open http://localhost:3600/examples/.

## The button set

Every button is a pill. Four variants, the website kit's names:

| Variant     | Class                 | Use for                                                     |
| ----------- | --------------------- | ----------------------------------------------------------- |
| `brand`     | `.na-pill`            | the ONE call to action on a screen (blue)                    |
| `primary`   | `.na-pill--dark`      | a decisive action inside a section (ink)                     |
| `secondary` | `.na-pill--secondary` | navigation and utility: back, cover, full screen, download   |
| `ghost`     | `.na-pill--ghost`     | quiet header links, cancel                                   |

Sizes: `md` (40px), `sm` (34px), `icon`, `icon-sm`. `<Button>`, `<ButtonLink>`, `<NavBackButton>`, and `pillClass()`
for elements that are not ours (a Next `<Link>`). Never put back/close/previous on blue.

## Tailwind

The preset reproduces every `v2-*` value in the website's `tailwind.config.js` (69 of 69, checked 3 Dec 2026), so the
website can replace its hand-kept mirror with:

```js
presets: [require('@nerd-apply/brand-kit/tailwind-preset')],
```

## Changing something

1. Edit the source: `tokens/tokens.json`, `src/css/*.css`, `src/book-viewer/*`, `src/react/*`.
2. `pnpm build` (regenerates `dist/`), then `pnpm check` (types, and fails if `dist/` is stale).
3. Commit source and `dist/` together. Consumers move by bumping the commit they pin.
