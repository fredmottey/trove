# iOS v1 verification

Status on 2026-12-26. "Passed" means the check ran and succeeded. T11 (an independent review on a real iPhone) has not started.

| Task                   | Built | Checked                                                                 | Still to check                                          |
| ---------------------- | ----- | ----------------------------------------------------------------------- | ------------------------------------------------------- |
| T01 Current work       | Yes   | Lint, types, unit, web browser tests                                    | Merge of PR #2                                          |
| T02 Database           | Yes   | 8 import and account tests in embedded PostgreSQL                       | pgTAP and the real sign-up test, which need Docker (CI) |
| T03 iOS shell          | Yes   | Project file parses; plists valid; `ios:build` runs                     | **Never compiled for iOS**                              |
| T04 iOS mode           | Yes   | Browser tests; bundle has no demo code                                  | Safe areas and keyboard on a phone                      |
| T05 Accounts           | Yes   | Browser tests with a fake backend                                       | Real email codes; Keychain on a device                  |
| T06 Search             | Yes   | Swift tests for field mapping, missing IDs and errors                   | Live Apple results; a city outside the US               |
| T07 Share extension    | Yes   | Swift tests for links and the capture store; syntax only for the screen | Everything on a device; gate H5                         |
| T08 Import             | Yes   | Browser tests: failed save, retry, duplicate, signed-out, offline       | VoiceOver                                               |
| T09 Map                | Yes   | Browser test for the filtered hand-off; syntax only for the screen      | The map itself; 50 places                               |
| T10 Deletion and pages | Yes   | Database and browser tests                                              | Gate H6 copy approval                                   |
| T11 to T13             | No    |                                                                         | Blocked by the gates below                              |

## Known risks

- The native code may need small fixes when Xcode first compiles it. The bridge and share screen have only been checked for syntax.
- What Instagram sends is still unknown. Debug builds show it on the share screen.
- The app icon is a placeholder drawn for this build. The privacy and support text are drafts.

## Next, in order

1. Accept the Xcode license: `sudo xcodebuild -license`, then `sudo xcode-select -s /Applications/Xcode.app`.
2. Compile, run the Swift tests, and fix anything Xcode reports.
3. Merge PR #2, then the app branch, then follow "Opening sign-up" in `DEPLOYMENT.md`.
4. Join the Apple Developer Program, install on an iPhone, and run H5 and T11.
