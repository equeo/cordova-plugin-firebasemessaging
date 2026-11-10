# Validation — 10 November 2026

## Environment and selected versions

- Node 24.21.0 LTS and npm 11.19.0 exercised for release checks. Initial exploratory
  checks also used the host's Node 26 runtime; the final checks were repeated on 24.
- Cordova CLI 13.0.0; clean applications with cordova-android 15.1.0 and
  cordova-ios 8.2.0. Minimum iOS 8.0.0 result enum headers also inspected.
- Android: minimum API 24, compile/target API 36, Build Tools 36.0.0, Kotlin 2.1.21,
  AGP 8.10.1, **Gradle 8.14.2**, OpenJDK 17.0.19.
- Apple: deployment target iOS 15, Xcode 27.2 (27B52), Swift compiler 6.4.2;
  package language mode Swift 5. Required minimum: Xcode 26.2 / Swift 6.2.3.
- Firebase Apple 13.1.1 resolved through official Cordova SPM integration.
- Firebase Android BoM 35.1.0 resolved Messaging 26.0.1; Google Services 4.5.0.
- Robolectric 4.17 and JUnit 4.13.2 in the generated test application only.

## Automated results

| Command / validation                                     | Actual result                                                                                        |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `npm ci`                                                 | Passed from package-lock.json                                                                        |
| `npm run build`                                          | Passed; CommonJS JavaScript and declarations generated                                               |
| `npm test`                                               | 63 tests passed across bridge and configuration suites                                               |
| `npm run lint`                                           | Passed, ESLint 10.14.0                                                                               |
| `npm run typecheck`                                      | Passed, strict bridge and consumer with @types/cordova 11.0.3; consumer declaration checking enabled |
| `npm run format:check`                                   | Passed                                                                                               |
| `npm run check:generated`                                | Passed; recomputes output without modifying it                                                       |
| `npm run check:package`                                  | Passed; checks required native/distribution files and excludes Firebase configuration                |
| `npm pack --dry-run`                                     | Passed; no real credentials or node_modules included                                                 |
| `npm run test:native:swift`                              | 7 XCTest tests passed, real Foundation state/payload/configuration code                              |
| Android `:app:testDebugUnitTest`                         | 9 JUnit/Robolectric tests passed, zero failures/skips                                                |
| Clean Cordova Android `cordova build android`            | Passed; APK generated with Kotlin sources compiled                                                   |
| Clean iOS `xcodebuild ... CODE_SIGNING_ALLOWED=NO build` | Passed for arm64 and x86_64 simulator slices                                                         |
| Cordova installation from unpacked npm artifact          | Passed on both native platforms                                                                      |
| Repeated `cordova prepare`                               | Passed twice; resource/scene modifications remained idempotent                                       |
| `git diff --check`                                       | Passed                                                                                               |

The smoke command used the package extracted from `npm pack`, not an installed
TypeScript build environment. The first pristine installation exposed missing hook
dependency resolution; the implementation now uses Cordova/platform-owned parsers.
The first Android install also exposed that legacy `target-dir="src/..."` does not
compile Kotlin in Cordova 15. The final plugin uses `app/src/main/kotlin/...`; the
successful build executes `compileDebugKotlin` and the tests exercise that code.

Native tests cover initial state/non-consuming reads, warm-launch exclusion, queue
ordering/bounds/ownership/recreation, interaction deduplication, concurrent Kotlin
receipts, actual Swift/Android normalization against legacy fixtures, invalid Firebase
app IDs, silent-message routing, and channel creation/error handling. One Android
integration test constructs a notification PendingIntent using the actual selected
Firebase SDK and verifies the legacy click action's flat data payload.

The final Swift changes (malformed configuration validation and silent-push adapter)
were recompiled in the same clean Cordova application after the artifact build.
The final JavaScript event-target changes were rebuilt and tested independently;
JavaScript assets do not change native compilation. Final package verification was
rerun after documentation and generated artifacts were updated.

## Reproduction

```sh
npm ci
npm run check:generated
npm run build
npm test
npm run lint
npm run typecheck
npm run format:check
npm run check:package
npm pack --dry-run
npm run test:native:swift
node scripts/smoke.cjs android --build
node scripts/smoke.cjs ios --build
```

Android smoke needs JDK 17, Android SDK 36 / Build Tools 36.0.0 and a Gradle command
on PATH; Cordova generates its own pinned wrapper. iOS needs Xcode 26.2+.
`FCM_SMOKE_DIR` optionally selects the temporary application directory;
`FCM_PLUGIN_SOURCE` optionally selects a local plugin folder (for example an unpacked
npm tarball). Synthetic, clearly named build configurations are generated only in
that temporary application. They cannot perform real Firebase delivery.

## Not verified / remaining release work

- Real-device APNs/FCM delivery, signing/provisioning, actual permission prompts,
  token generation/refresh/revocation, topic delivery, and all physical lifecycle
  scenarios require the application's real Firebase files, APNs setup and devices.
  Complete DEVICE-TESTS.md before shipping. Compilation and Robolectric are not
  evidence of successful device delivery.
- GitHub Actions are configured with maintained action majors (checkout/setup-node
  7, setup-java/setup-gradle 6, upload-artifact 7) and supported runners; workflows
  were not dispatched to GitHub from this task.
- SDK token APIs are deprecated in these newly selected Firebase SDKs but remain
  necessary to preserve token-addressed backends. The supported Messaging component
  is used, never the obsolete Instance ID component. See COMPATIBILITY.md for the
  exact conflict and future migration requirement.
- `npm ci` reports 31 moderate development-tool dependency advisories arising from
  upstream glob/minimatch ranges. There are **no production npm dependencies** in
  this plugin. The suggested automatic fix downgrades major tooling, so it was not
  applied. Revisit patched Cordova/ESLint transitive dependencies before release;
  avoid forcing untested major dependency overrides.
- The npm package was built locally; it was not published and no remote branch was
  pushed. Use the local installation command until a release is published.
