# apps/web

The website (Next.js). Pages in `app/`, one folder per part of the product in `features/`, shared
engines in `shared/`, house bricks in `components/ds/`, raw parts in `components/ui/`, this app's
doors in `lib/`, its Claude Design copy in `design/` (with `design.config.json` here). Imports only
point down: app, features, shared, components/ds, components/ui, lib, then packages/.
