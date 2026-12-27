# iOS v1 verification

Status on 2026-12-26. "Passed" means the check ran and succeeded. T11 (an independent review on a real iPhone) has not started.

| Task                   | Built | Checked                                                                                                  | Still to check                                               |
| ---------------------- | ----- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| T01 Current work       | Yes   | Lint, types, unit, web browser tests                                                                     | Production deploy (Supabase rejected the access token)       |
| T02 Database           | Yes   | 8 tests in embedded PostgreSQL; pgTAP in CI                                                              | Hosted project                                               |
| T03 iOS shell          | Yes   | Builds with Xcode 26 (CI) and 27.3; runs in an iPhone 18 Pro simulator (iOS 27.3)                        | A physical iPhone; iOS 18                                    |
| T04 iOS mode           | Yes   | Browser tests; bundle has no demo code                                                                   | Small iPhones and large text                                 |
| T05 Accounts           | Yes   | Browser tests with a fake backend; real code sign-up and deletion against local Supabase in CI           | Hosted email delivery; Keychain on a physical iPhone         |
| T06 Search             | Yes   | Swift tests for field mapping, missing IDs and errors; live Apple search in the simulator                | A city outside the US; offline and rate limits               |
| T07 Share extension    | Yes   | Swift tests for links and the capture store; in the simulator, sharing from Safari, Undo and import work | Sharing from Instagram (gate H5); offline; a physical iPhone |
| T08 Import             | Yes   | Browser tests: failed save, retry, duplicate, signed-out, offline                                        | VoiceOver                                                    |
| T09 Map                | Yes   | Browser test for the filtered hand-off; in the simulator, a live pin opens its place                     | 50 places; places Apple cannot find                          |
| T10 Deletion and pages | Yes   | Database and browser tests                                                                               | Gate H6 copy approval                                        |
| T11 to T13             | No    |                                                                                                          | Blocked by the gates below                                   |

## Known risks

- The simulator run used a debug build, a temporary UI test script and an in-memory backend. Those tests are not in the repository, so CI does not repeat them.
- What Instagram sends is still unknown. Debug builds show it on the share screen.
- The app icon is a placeholder drawn for this build. The privacy and support text are drafts.

## Next, in order

1. Replace the rejected `SUPABASE_ACCESS_TOKEN` secret, rerun the production deploy and check the live photos.
2. Set up email using "Opening sign-up" in `DEPLOYMENT.md`, then merge PR #3 and turn on sign-up.
3. Join the Apple Developer Program, install on an iPhone, and run H5 and T11.
