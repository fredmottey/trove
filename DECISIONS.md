# Prototype decisions

- Product is Trove. The private service is a personal library. The public browser-only demo adds a DC restaurant guide, interactive map and simulated reciprocal friendships. Native Instagram capture/recognition, uploads, hosted social features and beta moderation remain deferred.
- Public demo is the default. Its changes are browser-local, resettable, and isolated from authenticated data; it needs no hosted credentials. Private libraries are invite-only through `trove_members`, and hosted signup is disabled. No automatic demo-to-account import.
- Supabase project: `pmydadqtvfmgnbjklwam`, dedicated to Trove and created empty in November 2026 after the original `abkfayyocpyzhbdsvlbv` was paused past its restore window (its June 2025 backup held no users or app data). CI applies the versioned migrations; never reset it or repair migration history automatically.
- Backend is PostgreSQL + Supabase Auth/Data API/RPC. `Library` isolates the frontend persistence contract; SQL stays versioned. Hosted Supabase can later be replaced with self-hosted Supabase and static frontend hosting. Replacing Supabase Auth/Data API with a custom server would require a new adapter.
- Keep the four existing rating dimensions, each optional 1–5; require at least one to publish. Publishing is atomic with marking Been. Deleting a review preserves the place and Been state.
- Source of DC starter facts: individual MICHELIN pages linked from `src/trove/seeds.ts`, verified 2026-11-13. No copied reviews, fabricated visits, or implied affiliation. Photos are openly licensed (CC BY) with creator, license and changes recorded in `public/images/restaurants/sources.json` and credited on the detail page. The MICHELIN photos first used for design review were removed on 2026-12-26; seven restaurants use a placeholder until we have our own or permitted photos. Recognition is historical source metadata, not a Trove score or promise of current award status.
- Source repository and `origin` are `fredmottey/trove`. Access was verified through Git and the connector. The two upstream authentication commits are merged. Preserve the original profile migration unchanged; the current public/private UI replaces the former login wall, `/auth` redirects to `/profile`, and compatibility auth imports share the environment-configured client.
- Vercel + GitHub Actions + Cloudflare subdomain `trove.fredmottey.dev`. Root domain is untouched. GitHub Actions is the production deployment gate (CircleCI config retained, inactive). Remote deployment and provider provisioning must be verified independently of local build success.

- Tooling: explicit Capacitor peer dependency restores standard npm installs. Vite and the new test/deployment tooling were updated together; the old scaffold component tagger was removed because it pins the older Vite peer range. Capacitor uses the Trove app ID `dev.fredmottey.trove` and bundled assets instead of an external preview server.

- Removed the obsolete Bun lockfile because npm is the supported package manager and the binary lock still recorded removed scaffold dependencies.

- The local design preview uses a dark charcoal/olive theme and restaurant photography. Photos are display metadata keyed by seed identity, so existing browser saves/private rows need no migration. The user approved the design in the local preview before deployment.


## Interactive discovery demo (F03–F08)

- Explore contains twelve sourced DC restaurants. A fresh demo starts Alex with three saves. Existing v1 browser records become Alex’s library on the next write, preserving record IDs, save dates and personal content. Reset restores the small initial library and sample circle.
- Identity follows the branch ID across catalog, map, detail, friend activity and saves. Manual captures can explicitly match a known branch or create an unverified place. Known branches retain the MICHELIN citation and can also carry a private discovery URL. The offline DC basemap uses verified address points from DC GIS. Missing coordinates keep the restaurant in list results and in the map index. Geography provenance is in `public/maps/sources.json`.
- A save can belong to multiple named collections. Membership can be edited on the place; the last removal retires an empty collection in the demo. Removing a save drops its note, tags, memberships and shared-save activity. An independent review survives. First review publication marks Been; editing that review respects later status changes.
- Four existing rating dimensions remain optional individually. Best-time and seating tips accompany the review. The public demo models explicit Friends sharing and private notes through four switchable local diners. Initial friend activity contains sample saves without invented visits, scores or reviews. An accepted relationship grants feed access, and unfriend, block, deletion and visibility edits change the feed and detail together. Switching diners is a demonstration control; the hosted private adapter continues to use its own account and RLS.
- City, region, neighborhood, cuisine, collection, tag, state and inclusive local saved-date bounds use the same predicate in list and map. Asian is a parent filter for more specific cuisines; the original cuisine stays visible. Suggest for me uses the selected list, cuisine and neighborhood and cycles through matching places. No provider ranking or live availability is used.
- The small DC catalog is bundled and searched locally. The demo provides single selections within each filter category and keeps a complete accessible map index for closely spaced branches. Hosted provider search, geolocation, viewport queries and cursor pagination remain production work.

- Show an overall score alongside Food, Ambience, and Service on restaurant cards and details. Each rated dimension has equal weight, including optional Vibe when supplied. Missing scores are excluded. Show the viewer’s own ratings first, then visible friend averages. For an unrated starter restaurant in the public demo only, a separately labeled illustrative scorecard demonstrates the breakdown without creating a visit, review, or friend activity.

## iOS v1 (see `docs/ios-v1/PLAN.md`)

- Departure from PRD F02: v1 saves the shared link and the user searches for the restaurant by name. Automatic recognition is deferred because Meta's official endpoint no longer returns useful metadata and we do not scrape Instagram.
- Departure from PRD import states: `pending`, `saved`, `dismissed`. There is no asynchronous processing step without automatic recognition.
- Apple MapKit supplies live restaurant details. Only the Apple Place ID and text the user typed are stored.
- Friends, collections, photo uploads and visit tips are not in the first iOS release.
- Capacitor 8, not 9: version 9 needs Node 24 and a new SwiftUI app entry point, while this repo is on Node 22. The unused Android package was removed because it was still on version 7.
- The iOS app has its own small shell (`src/trove/IosApp.tsx`) and shares forms, cards and filters with the web. `scripts/prepare-ios.mjs` fails the build if demo or test code reaches the app.
- Swift that does not need Capacitor lives in `ios/App/TroveKit`, so it can be tested without a simulator.
- Accounts are open once hosted sign-up is enabled. `trove_join()` creates the membership on first use, replacing manual inserts.
- The share extension saves immediately and offers Undo, instead of asking for confirmation first. The restaurant is confirmed later in the app.
