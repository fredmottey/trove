# Trove

Interactive DC restaurant prototype with a browser-local demo and optional private Supabase libraries.

Explore twelve sourced restaurants, compare the list and map, or use **Suggest for me** to narrow the guide by cuisine, neighborhood, and visit history. Open a restaurant to see its address, official website, source, and photo credit. Save it to add a private note, collections, tags, ratings, and practical tips.

In **Friends**, switch between sample diners to try requests, sharing, and saving a recommendation. Each diner has a separate local library. Demo saves and reviews default to private. Your space lets you reset the demo or sign in to the separate invited-member library.

## Prototype setup

Use Node 22 (`nvm use`), then `npm ci` and `npm run dev`. No credentials are needed for the public demo.

Check changes with `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e` (install Chromium first). Database tests require Docker and local Supabase.

See [DEPLOYMENT.md](DEPLOYMENT.md) for GitHub Actions CI, database migrations, invites, Vercel, Cloudflare DNS, rollback, and self-hosting. See [DECISIONS.md](DECISIONS.md) for scope and seed provenance. Target source: `fredmottey/trove`; target URL: `https://trove.fredmottey.dev`. These are deployment targets, not a claim that the services are live.

## Repository and stack

Source: [fredmottey/trove](https://github.com/fredmottey/trove). Built with Vite, React, TypeScript, Tailwind CSS, shadcn/ui, and Supabase. GitHub Actions verifies changes and deploys through Vercel.

## iOS app

The iPhone app is in `ios/`. It uses app ID `dev.fredmottey.trove` and requires iOS 18 and Xcode 26 or later. Set the two `VITE_SUPABASE_*` values in `.env.local`, then:

```sh
npm run ios:build      # build the iOS version of the web app and copy it in
npm run ios:open       # open Xcode
npm run test:e2e:ios   # app screens in Chromium with fake native and backend responses
npm run test:swift     # capture, link and search logic
```

See [the plan](docs/ios-v1/PLAN.md) and [what has been verified](docs/ios-v1/verification.md).
