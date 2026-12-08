# brand-kit

The one brand kit. Read README.md first.

- One rule, one place. A value lives in `tokens/tokens.json`; a button look lives in `.na-pill*`; the book viewer
  lives in `src/book-viewer/`. Never add a second copy in a consumer repo; change it here.
- `dist/` is committed and generated. Edit `src/` or `tokens/`, run `pnpm build`, commit both. `pnpm check` fails on a
  stale `dist/`.
- The book viewer is plain DOM on purpose (page-flip reparents the leaves; React reconciling them breaks it). The
  React `<BookViewer>` only mounts it. Keep it framework-free so plain-HTML books can use it.
- Keep the website's `v2-*` Tailwind names exactly (the preset must stay a drop-in for its mirror).
- No example PDF is committed: real guides are about real students.
