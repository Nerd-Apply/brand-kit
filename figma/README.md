# Figma

The Figma library is organised to match this repo, so a designer and an engineer name the same thing the same way.

| Figma page   | Repo                                   | Names to use                                                     |
| ------------ | -------------------------------------- | ---------------------------------------------------------------- |
| Tokens       | `tokens/tokens.json`                   | `color/brand/500`, `color/gray/900`, `text/sm`, `radius/full` …  |
| Buttons      | `.na-pill*` in `src/css/brand.css`, `<Button>` | variant `brand / primary / secondary / ghost`, size `md / sm / icon` |
| Surfaces     | `.na-card*`, `.na-badge*`, `<Card>`, `<Badge>`, `<MetricCard>`, `<SectionCard>` | card tone `marketing / flat / section` |
| Type         | `.na-eyebrow`, `.na-display`, `.na-lede` | serif only for identity and trust                                |
| Chrome       | `.na-chrome`, `.na-bg`, `<Chrome>`, `<Background>` |                                                         |
| Book viewer  | `src/book-viewer/`, `src/css/book-viewer.css` | stage, leaf, bar, folio                                   |

## Tokens into Figma

`tokens/tokens.json` is in the Tokens Studio for Figma format (every value has `value` and `type`). Load it in Tokens
Studio (Settings, sync to this GitHub repo, file `tokens/tokens.json`) and the variables in Figma come from the same
file the code does. Change a value in one place: edit `tokens.json`, run `pnpm build`, commit; then pull in Tokens
Studio. Do not edit a token's value in Figma without making the same change here.
