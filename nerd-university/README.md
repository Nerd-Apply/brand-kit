# Nerd University

Nerd Apply's fictional sample college, kept here as the default college: content and pictures that fill anything a real
college's kit cannot supply, and the whole of a fast demo. It has no website. Its words and drawings come from the Nerd
University sample guide (NerdApply_Sales_Demos/sample-guides). Its photographs are the generated `nu-*` pictures (below);
the eight employer marks were made for it; the seal is the Opportunity Viewer's mark.

Moved from `design-survey/schools/nerd-university` on 3 Dec 2026. `design-survey` reads it from here
(`$NERD_UNIVERSITY_DIR`, default `../brand-kit/nerd-university`), so its layout is a design-survey school folder:

```
kit.json             the brand: college names, colours (--og-* roles), fonts, fixed pictures, words that must never print
content.json         the college's slot values ("values"), and per-design overrides ("designs": {"bold": {...}})
designs/<id>.json    values only that theme draws: "values", and "reader": {"<reader>": {...}}
readers/<reader>.json  the reader's lines for this college, plus per-design overrides
reader.json          John Doe's application, the source-of-truth dummy reader (design-survey/readers/john-doe.json)
survey.json          {"program": "..."}: what the survey page names
manifest.json        one entry per file under assets/: { file, role, source }
assets/              every picture and font the kit and content name
tools/               cut-assets.py (the pictures, cut from the guide), make-employer-logos.py (the employer marks)
```

The college's own name prints only through the kit: content says `{{college.name}}` and `{{college.short}}`, so a kit
can rename the college without touching the content.

Rules:

- No real college's picture, no real student's page and no real employer's logo or name goes in here. The guide's
  eight employer logos were real companies'. They are replaced by marks made in `tools/make-employer-logos.py`
  (Airbnb by Nerdstay, Anduril by Nerdlight Systems, Datadog by Nerdtally, Figma by Nerdframe, Moderna by Nerdgene,
  Stripe by Nerdpay, Zoox by Nerdride, S&P Global by Nerdindex). The old names are in `kit.json` `never`, so a build
  fails if one comes back.
- Every file under `assets/` has exactly one entry in `manifest.json`: `role` is the `kit.json` asset key that names
  the file (the first, where two do), or `null`; `source` says where it came from. `pnpm check` fails otherwise
  (`scripts/check-nerd-university.mjs`).
- No stock photograph (Theo, 7 Dec 2026). Every photograph is a `nu-*` picture generated for Nerd University with
  gemini-3-pro-image, copied from guides `packages/survey/themes/assets/v1/` (its CREDITS.txt describes each); the
  manifest says which old guide photo each one replaced. What is still cut from the guide is not photography: the
  campus map and road drawings, the club icons, the mascot and the QR code.
