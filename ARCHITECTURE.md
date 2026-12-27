# Trove architecture

Trove is a React/TypeScript single-page application built with Vite. Vercel serves the static bundle at `trove.fredmottey.dev`; Cloudflare provides DNS. There is no custom application server.

The active application lives in `src/trove/`, mounted by `src/App.tsx`. React Router handles navigation, TanStack Query handles asynchronous reads/mutations and cache invalidation, and Zod validates place and review inputs. The responsive dark theme uses app-specific CSS alongside Tailwind/shadcn primitives. Older page/auth components remain for compatibility; they are not the main application.

Both storage modes implement the same `Library` interface:

- **Public demo:** no login; places and reviews are stored in the visitor’s `localStorage`. A sourced list of 12 DC restaurants initializes the library. A fresh demo starts with three of them saved; reset restores that state. Openly licensed photos, the DC basemap and their source metadata are static assets.
- **Private library:** the Supabase adapter uses Auth, the generated Data API, and PostgreSQL. Membership is invite-only. Database tables are `trove_members`, `trove_places`, and `trove_reviews`; row-level policies restrict records to their owner. A database function publishes a review and marks the place visited in one transaction. Demo data is kept separate from private data.

SQL migrations include the original profile/auth setup and additive Trove tables/functions. Private-library code is implemented, but hosted Trove migrations, membership, and authentication configuration have not been verified as deployed. The live prototype currently operates as the browser-local demo.

GitHub Actions runs lint, type checks, unit, database and browser tests on pull requests. A merge to `main` then applies the additive migrations and deploys through the pinned Vercel CLI. The CircleCI config is inactive.

## Tests

| Layer | Coverage | Command |
| --- | --- | --- |
| Unit | Combined filters, rating validation, API response mapping | `npm test` |
| Integration | Browser-storage persistence/reset, preserving form input after save failure, SQL migrations and ownership/constraint/transaction behavior in embedded PostgreSQL (PGlite) | `npm test` |
| Database | pgTAP checks against local Supabase for membership, ownership, ratings, review publication, and profile roles | `npm run test:db` |
| End-to-end | Public save/review/reload/filter/reset flow, dark theme and photo loading, old auth URL compatibility; desktop and mobile Chromium | `npm run test:e2e` |
| Private end-to-end | Invited-user login, durable place creation, and deletion against disposable local Supabase | `npm run test:e2e` with local test credentials |

Private end-to-end and pgTAP tests need Docker, so they usually run in CI. Embedded PostgreSQL tests stub the Auth identity helper; they do not establish hosted Auth/API correctness.

## iOS app

`src/App.tsx` picks a shell at build time: `Trove.tsx` for the web, `IosApp.tsx` for the app. Both use the same `Library`, forms and filters.

- **Share extension** (`ios/App/ShareExtension`) writes each shared link to its own file in the App Group. It has no login and no network access.
- **Import** (`src/trove/imports.ts`, `Import.tsx`): the app copies captures into `trove_imports`, and removes each file only after the database confirms it. `trove_confirm_import` turns one into a saved place; the capture ID makes retries safe.
- **TroveKit** (`ios/App/TroveKit`) holds link cleaning, the capture store, Apple Maps search and the map screen. `TroveNativePlugin.swift` only translates between it and `src/trove/native.ts`.
- **Apple data** is shown live. Only the Place ID and the user's typed text are saved.
- **Sessions** are stored in the Keychain.

Photo uploads and hosted social features remain outside the current scope.
