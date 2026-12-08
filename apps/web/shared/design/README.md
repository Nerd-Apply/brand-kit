# shared/design/

The app's generated design. A Claude Design project is one app file holding many screens
(`../../design/<App>.dc.html`), so its generated code serves many pages and lives here:
`generated/` (made by nd-design; never edited by hand), `patches/` (the swaps that point the design
at live data) and `server/` (loads the live data the design reads). A page in `app/` only opens the
design on the right screen.
