# Trove iOS v1: agent execution plan

Prepared 2026-12-26. Approved and built the same day through T10. Current state and remaining checks: [verification.md](verification.md).

**Goal:** an iPhone app on TestFlight, then the App Store, where a person can sign up, share a restaurant post from Instagram, confirm the restaurant, find it on a list or map, mark it Want to go or Been, and rate it.

## 1. Rules for every agent

1. Read `AGENTS.md`, `DECISIONS.md` and this file first. `PRD.md` is background; where it conflicts with section 2, section 2 wins.
2. Work on one task card at a time, on a branch named `ios-v1/<task-id>`. Start only when its dependencies are merged.
3. Edit only the files the card owns. If you need another file, stop and report it.
4. Section 4 contracts are fixed. If one is wrong, propose the change; do not work around it.
5. Write the test for each acceptance item. Report exact commands and results, including anything you could not run.
6. Never fetch an Instagram page, use an Instagram login, or scrape metadata.
7. Never commit secrets, signing files or personal details. Never run migrations or change settings on the hosted project by hand.
8. Commit, push, open PRs, upload builds and submit to Apple only with Fred's approval.
9. No em dashes in code comments, docs or UI copy you write.
10. End each task with a short "How this works" note: what was built, why this approach, and one thing likely to break. Fred must be able to explain the code.

**Standard checks** (called `CHECKS` below):

```sh
npm run lint && npm run typecheck && npm test && npm run build
npm run test:e2e && npm run test:e2e:ios
npm run test:swift   # needs a working Xcode
```

Baseline on 2026-12-26: 10 of 10 tests pass, typecheck is clean, lint has 0 errors and 8 existing warnings. `npm run build`, Playwright and `test:db` were not run for this baseline.

## 2. Decisions

Defaults apply unless Fred changes them.

| ID  | Decision                                 | Default                                                                                                                               | Reason                                                                                                 |
| --- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| D1  | Instagram recognition                    | Save the link, then the user searches by name                                                                                         | Meta's official endpoint no longer returns author name or thumbnail; the share payload is undocumented |
| D2  | Restaurant search                        | Apple MapKit, called from Swift                                                                                                       | No API key or per-call bill                                                                            |
| D3  | What we store from Apple                 | Only the Place ID. The saved name and city are the user's own typed text; Apple's name, address and pin load live and are never saved | Apple recommends Place IDs for persistence but restricts storing Map Data. **See gate H3**             |
| D4  | Minimum iOS                              | 18.0                                                                                                                                  | `MKMapItem.identifier` (Place ID) requires it                                                          |
| D5  | App shell                                | Capacitor, reusing the React UI, with small Swift pieces                                                                              | Fastest route from the current code                                                                    |
| D6  | Sign-in                                  | Email code, plus the existing password form                                                                                           | Codes avoid deep-link work; App Review can use a password account                                      |
| D7  | Guest mode on iOS                        | None; sign-in required                                                                                                                | Saves belong to an account; the demo has simulated people                                              |
| D8  | Friends, collections, photos, visit tips | Not in v1                                                                                                                             | No content is visible between users, which defers most of F10                                          |

Departures from the PRD to record in `DECISIONS.md` (T01): D1 (automatic recognition required), D8, and the simplified import states in C1.

## 3. Human gates (Fred)

| Gate | Action                                                                                                                                                          | Blocks                             |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| H1   | Install full Xcode, open it once, then run `sudo xcode-select -s /Applications/Xcode.app`. Uploads need Xcode 26 or later                                       | T03                                |
| H2   | Enroll in the Apple Developer Program and share the Team ID with the agent                                                                                      | Device builds, T12                 |
| H3   | Read the MapKit terms in the current Apple Developer Program License Agreement. Confirm that D3 (Place ID plus user-typed text) is acceptable                   | Public release; ideally before T06 |
| H4   | In hosted Supabase: configure an email sender (SMTP), put the one-time code in the sign-up and sign-in templates, then allow sign-ups **after T02 is deployed** | T12                                |
| H5   | Share one Instagram post, reel and profile from a real iPhone during T07                                                                                        | Closing T07                        |
| H6   | Approve privacy policy, support page, app name, icon and screenshots                                                                                            | T12, T13                           |

If H3 fails, keep the C2 interface and replace the provider with an open-data source (evaluate Foursquare OS Places and Overture licensing first).

## 4. Shared contracts

### C1. Database (additive migration)

`trove_places` gains nullable columns: `city text`, `region text`, `place_provider text`, `provider_place_id text`.

- `name`, `city` and `region` hold only text the user typed. `location` holds the typed city, or a typed address for manual places. Never prefill them from Apple results.
- Provider and ID are both null or both set.
- Partial unique index on `(owner_id, place_provider, provider_place_id)` where the ID is not null.

New table `trove_imports`:

| Column                      | Rule                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------ |
| `id uuid`                   | Primary key, generated on the phone; this is the retry key                           |
| `owner_id uuid`             | References `trove_members(user_id)`, cascade on delete                               |
| `source_url text`           | HTTPS, maximum 2048                                                                  |
| `shared_text text`          | Default empty, maximum 5000                                                          |
| `state text`                | `pending`, `saved` or `dismissed`                                                    |
| `place_id uuid`             | Nullable; must belong to the same owner; deleting a place must not delete the import |
| `captured_at`, `created_at` | `timestamptz`                                                                        |

Functions:

- `trove_join()`: adds the signed-in user to `trove_members`; safe to repeat.
- `trove_confirm_import(p_import_id uuid, p_place jsonb) returns uuid`: in one transaction, creates the place or finds the existing one by provider ID, marks the import `saved`, and returns the place ID. Repeating it returns the same ID. If the import row does not exist yet, it is created, so adding without a link uses the same safe path (`source_url` may then be empty). It never overwrites an existing note, status or review.
- `trove_delete_account()`: deletes only `auth.uid()` from `auth.users`; cascades remove the rest.

`trove_join` and `trove_delete_account` need `security definer`, `set search_path = ''`, no caller-supplied user ID, and execute rights for `authenticated` only. `trove_confirm_import` uses `security invoker`.

### C2. Native bridge (`src/trove/native.ts`)

```ts
export type PlaceCandidate = {
  provider: "apple";
  providerPlaceId: string | null; // Apple can omit it
  name: string;
  address: string;
  city: string;
  region: string;
}; // Display only, except provider and providerPlaceId. See D3.
export type Capture = {
  id: string; // UUID created by the share extension
  sourceUrl: string;
  sharedText: string;
  capturedAt: string; // ISO 8601 UTC
};
export interface TroveNative {
  searchPlaces(o: {
    query: string;
    near?: string;
  }): Promise<{ places: PlaceCandidate[] }>;
  resolvePlaces(o: {
    providerPlaceIds: string[];
  }): Promise<{ places: PlaceCandidate[] }>;
  showMap(o: {
    places: { id: string; providerPlaceId: string; title: string }[];
  }): Promise<{ selectedId: string | null }>;
  listCaptures(): Promise<{ captures: Capture[] }>;
  ackCapture(o: { id: string }): Promise<void>;
}
```

Provide a deterministic fake for browser tests. It must not be reachable in a production build.

### C3. Capture handoff

1. The share extension writes one JSON file per capture to the App Group `group.dev.fredmottey.trove`, atomically.
2. The app calls `listCaptures()` on launch and on resume.
3. When signed in, it asks "Add these links to this account?" the first time captures predate the session, then inserts `trove_imports` rows by ID.
4. It calls `ackCapture()` only after the database confirms. A crash at any point leaves the file for the next attempt.

The extension never holds a login token and never uses the network.

### C4. iOS build flag

`VITE_APP_TARGET=ios`, set in the npm script (`.env.*` files are ignored by Git). Export `isIOS` from `src/trove/target.ts`. The web app keeps its current behavior.

## 5. Order of work

| Wave | Tasks         | Notes                                                           |
| ---- | ------------- | --------------------------------------------------------------- |
| 0    | T01           | Everything depends on it                                        |
| 1    | T02, T03, T04 | Can run in parallel; T03 needs H1                               |
| 2    | T05, T06      | T05 needs T02 and T04; T06 needs T03                            |
| 3    | T07, T08      | T07 needs T06; T08 needs T05 and builds against the fake bridge |
| 4    | T09, T10      | T09 needs T06 and T08; T10 needs T08                            |
| 5    | T11, T12, T13 | In sequence                                                     |

`src/trove/Trove.tsx` is the main conflict point: T04, T05, T08, T10 change it in that order. T06, T07 and T09 share the Xcode project, so they also run in order.

## 6. Task cards

### T01. Land the current work

- **Depends on:** Fred's approval to commit.
- **Owns:** the existing uncommitted files, `DECISIONS.md`, `ARCHITECTURE.md`, this file.
- **Do:** review the existing diff without redesigning it; add the section 2 decisions; correct stale text in `ARCHITECTURE.md` (it still describes CircleCI and says maps are absent); open a PR.
- **Accept:** `CHECKS` and `npm run test:e2e` pass; CI is green; no work is lost.

### T02. Database for open accounts and imports

- **Depends on:** T01. **Features:** F01, F02, F03.
- **Owns:** one new file in `supabase/migrations/`, `supabase/tests/`, `tests/database.test.ts`, `supabase/config.toml`, `scripts/test-local-env.mjs`.
- **Do:** implement C1. Enable sign-up and email confirmation locally so tests match the hosted setup. `20261226000100_protect_profile_role.sql` stops users from changing `profiles.role` wherever that table exists. The Supabase CLI skips the original profile migration because of its file name, so CLI-built databases have no `profiles` table.
- **Accept:**
  - User A cannot read, change, confirm or link User B's imports or places.
  - Confirming twice creates one place and preserves its note and review.
  - Deleting an account removes only that user's rows.
  - Anonymous users can call none of the functions.
  - A user cannot make themselves an admin.
  - `npm test` passes; `npm run test:db` passes locally or in CI (it needs Docker).

### T03. Native iOS shell

- **Depends on:** T01, H1. **Feature:** foundation.
- **Owns:** `ios/`, `capacitor.config.ts`, `package.json`, `package-lock.json`, `.gitignore`.
- **Do:** check Capacitor's docs for the newest stable major that supports the installed Xcode; align core, CLI and iOS packages to it. Generate the project with Swift Package Manager and commit it. Set iOS 18.0, iPhone only. Add an empty `TroveNative` plugin and prove one round trip to JavaScript. Add scripts `ios:build` (build with C4, then sync) and `ios:open`.
- **Accept:** a clean checkout builds from the command line; the simulator opens Trove; safe areas and the keyboard do not hide navigation or forms; `CHECKS` pass.
- **Verify:** `npm run ios:build`, then `xcodebuild` for an available iPhone simulator.

### T04. iOS product mode

- **Depends on:** T01. **Features:** F04, F05.
- **Owns:** `src/trove/target.ts`, `src/trove/Trove.tsx`, `src/trove/Browse.tsx`, `src/trove/Restaurant.tsx`, `scripts/prepare-ios.mjs`, related tests.
- **Do:** in the iOS build, make My places the home screen and show sign-in when signed out. Remove the demo, Friends, Suggest, starter-place import, DC-only labels and the MICHELIN footer. `prepare-ios.mjs` deletes `dist/images/restaurants` and `dist/maps`, which only the demo uses. Use the neutral placeholder for places without photos.
- **Accept:** no simulated diners or demo photos in the iOS `dist/`; list, filters, Want/Been and four ratings work for a private account; the web demo tests still pass.

### T05. Accounts

- **Depends on:** T02, T04. **Feature:** F01.
- **Owns:** `src/trove/Account.tsx` (extracted), `src/trove/session.ts`, `src/trove/supabase.ts`, `src/trove/Trove.tsx`, dependency files, related tests.
- **Do:** add email-code sign-up and sign-in using Supabase `signInWithOtp` and `verifyOtp`; keep password sign-in as a secondary option. Call `trove_join()` before loading the library. On iOS, store the session in Keychain through a maintained Capacitor plugin (explain the choice). Clear private caches on every account change.
- **Accept:** a new local user can sign up, save a place, restart and still be signed in; wrong and expired codes show clear errors; account B never sees account A's cached data.

### T06. Restaurant search

- **Depends on:** T03. **Feature:** F03.
- **Owns:** `ios/` search code, `src/trove/native.ts`.
- **Do:** implement `resolvePlaces` with `MKMapItemRequest` (memory cache only) and `searchPlaces` with `MKLocalSearch`, limited to food and drink places. `near` is a typed city; do not request location permission. Handle a missing Place ID, no results, offline and rate limits as separate outcomes. Do not return or log coordinates.
- **Accept:** two branches of one restaurant appear separately with addresses; a non-US city works; rapid typing sends debounced requests; Swift tests cover mapping and missing IDs.

### T07. Share from Instagram

- **Depends on:** T06; H5 to close. **Feature:** F02.
- **Owns:** `ios/` share extension and capture store.
- **Do:** implement the native half of C3. Accept URLs and plain text, extracting the first HTTPS link from text. Remove known tracking parameters but preserve the post path. Show "Saved to Trove. Open the app to finish." and close. In debug builds only, show the received type identifiers and values, for H5.
- **Accept:** works from Safari in the simulator with the app closed; two quick shares yield two captures; Undo removes the capture; acknowledged captures disappear and others survive a force quit; H5 results are written to `docs/ios-v1/instagram-payload.md` with account names removed.

### T08. Import inbox and confirmation

- **Depends on:** T05. **Features:** F02, F03, F05.
- **Owns:** `src/trove/Import.tsx`, `src/trove/imports.ts`, `src/trove/model.ts`, `src/trove/supabase.ts`, `src/trove/native.fake.ts`, `src/trove/Trove.tsx`, `src/trove/trove.css`, related tests.
- **Do:** build "Links to finish" and the web half of C3. Flow: open a link, type a restaurant and city, choose a branch, optionally set cuisine, note and Want/Been, save. Paste-a-link starts the same flow. "Can't find it?" allows a manual place with name and location. Users can dismiss a link. MapKit does not supply cuisine, so never guess one. Save the typed name and city, not the candidate's text; detail pages show Apple's address live and explain when it is unavailable offline. The typed city is required, so filters work offline.
- **Accept:** a failed save keeps the form and link; retrying creates one place; sharing an already saved restaurant opens the existing one unchanged; signed-out captures survive sign-in; everything works by keyboard and VoiceOver labels exist.

### T09. Map

- **Depends on:** T06, T08. **Feature:** F04.
- **Owns:** `ios/` map code, `src/trove/Browse.tsx`, related tests.
- **Do:** implement `showMap` as a native MapKit screen. Resolve Place IDs with `MKMapItemRequest` when it opens; keep results in memory only. Pass the currently filtered places. Tapping a pin returns its Trove ID and opens the detail page. Add "Open in Apple Maps" to detail pages.
- **Accept:** map and list show the same filtered set; places that cannot be resolved are counted and remain in the list; 50 saved places load without freezing; the web map is unchanged.

### T10. Account deletion and required pages

- **Depends on:** T08. **Feature:** F10, reduced.
- **Owns:** `src/trove/Account.tsx`, `src/trove/Legal.tsx`, `src/trove/Trove.tsx`, `ios/` privacy manifests, related tests.
- **Do:** add Delete account in the app with one clear confirmation, then clear Keychain, caches and pending captures. Add public `/privacy` and `/support` pages. Add privacy manifests for the app and extension based on the APIs actually used.
- **Accept:** deletion finishes in the app without email or a website; the same email can register again with an empty library; policy text matches the data actually collected; H6 approves the copy.

### T11. Release verification

- **Depends on:** T01 to T10. Use a fresh agent that wrote none of the code.
- **Owns:** `tests/e2e/ios-mode.spec.ts`, `docs/ios-v1/verification.md`. Report bugs; do not fix them here.
- **Do:** run all checks, then on a real iPhone: sign up, share from Instagram, confirm, filter, map, mark Been, rate, restart, delete the account. Repeat sharing while offline, signed out and with the app closed. Test large text, VoiceOver and a small iPhone.
- **Accept:** every acceptance item is marked pass, fail or not run, with evidence. No open data-loss, privacy or crash bugs.

### T12. TestFlight

- **Depends on:** T11, H2, H4, H6.
- **Do:** prepare the icon, build number, signing and beta notes; archive; upload after approval. Start with Fred as an internal tester, then invite friends as external testers. The first external build goes through Apple's review, and builds expire after 90 days.
- **Accept:** Fred and one other person complete share to saved place on their own phones using the hosted backend.

### T13. App Store

- **Depends on:** T12, H3, H6, and tester issues resolved.
- **Do:** draft the listing, privacy answers, age rating, screenshots and review notes. Create a password-based review account with sample places and explain how to test sharing. Fred submits.
- **Accept:** no listing claims automatic Instagram recognition; the review account works from a clean install; Fred approves the final submission.

## 7. After v1

1. **Screenshot import (v1.1):** share a screenshot, read its text on the phone, and prefill restaurant search.
2. Collections and visit tips in private libraries.
3. Friends, together with blocking, reporting and moderation.

## 8. Agent prompt

> Implement task **T__** from `docs/ios-v1/PLAN.md`. Read section 1, the contracts it uses, and its card. Confirm its dependencies are merged. State your approach in five lines or fewer, then build it and test every acceptance item. Do not push, deploy or change hosted settings. Finish with results per acceptance item, commands run, open risks and the "How this works" note.

## Sources

- [Apple: account deletion](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/)
- [Apple: upload requirements](https://developer.apple.com/support/upcoming-requirements/)
- [Apple: TestFlight overview](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/)
- [Apple: Place IDs in MapKit, WWDC25](https://developer.apple.com/videos/play/wwdc2025/204/)
- [Apple forum: storing Maps data](https://developer.apple.com/forums/thread/807656)
- [Meta: oEmbed changes](https://developers.facebook.com/blog/post/2025/04/08/oembed-updates/)
- [Capacitor: support policy](https://capacitorjs.com/docs/main/reference/support-policy)
