# features/

One folder per part of the product (`features/<area>/`). Inside, files are sorted by kind:
`<area>.tsx` at the root, then `components/` (.tsx and .css), `hooks/` (use* files), `server/`
(data loading and actions; the only place that calls packages/db), `logic/` (plain functions),
`tests/`, and `generated/` (never edited by hand). A feature never imports another feature: what two
features use moves to `shared/`.
