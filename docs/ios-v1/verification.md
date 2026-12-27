# iOS v1 verification

Status on 2026-12-26. "Passed" means the check ran and succeeded. T11 (an independent review on a real iPhone) has not started.

| Task                   | Built | Checked                                                                                        | Still to check                                         |
| ---------------------- | ----- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| T01 Current work       | Yes   | Lint, types, unit, web browser tests                                                           | Production deploy (PR #4 fixes the skipped deploy job) |
| T02 Database           | Yes   | 8 tests in embedded PostgreSQL; pgTAP in CI                                                    | Hosted project                                         |
| T03 iOS shell          | Yes   | Unsigned simulator build passes in CI with Xcode 26                                            | Running it, in a simulator and on a phone              |
| T04 iOS mode           | Yes   | Browser tests; bundle has no demo code                                                         | Safe areas and keyboard on a phone                     |
| T05 Accounts           | Yes   | Browser tests with a fake backend; real code sign-up and deletion against local Supabase in CI | Hosted email delivery; Keychain on a device            |
| T06 Search             | Yes   | Swift tests for field mapping, missing IDs and errors                                          | Live Apple results; a city outside the US              |
| T07 Share extension    | Yes   | Swift tests for links and the capture store; screen compiles                                   | Everything on a device; gate H5                        |
| T08 Import             | Yes   | Browser tests: failed save, retry, duplicate, signed-out, offline                              | VoiceOver                                              |
| T09 Map                | Yes   | Browser test for the filtered hand-off; screen compiles                                        | The map itself; 50 places                              |
| T10 Deletion and pages | Yes   | Database and browser tests                                                                     | Gate H6 copy approval                                  |
| T11 to T13             | No    |                                                                                                | Blocked by the gates below                             |

## Known risks

- The native code compiles but has never run. The bridge, share screen and map have not been exercised.
- What Instagram sends is still unknown. Debug builds show it on the share screen.
- The app icon is a placeholder drawn for this build. The privacy and support text are drafts.

## Next, in order

1. Accept the Xcode license: `sudo xcodebuild -license`, then `sudo xcode-select -s /Applications/Xcode.app`.
2. Run the app and share extension in a simulator, and fix what breaks.
3. Merge PR #4 and confirm the deploy. Set up email using "Opening sign-up" in `DEPLOYMENT.md`, then merge PR #3 and turn on sign-up.
4. Join the Apple Developer Program, install on an iPhone, and run H5 and T11.
