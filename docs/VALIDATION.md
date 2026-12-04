# Validation record

[AI:X — EXECUTE](https://0rwx.com/) · [Documentation index](README.md)

This is a dated record of observed results. It separates automated build evidence
from delivery behavior that still requires real devices and app credentials.
Reproduction commands are in [development](DEVELOPMENT.md).

The 4 December documentation rewrite passed formatting, local-link/heading checks,
fenced example syntax checks, and coverage of all public API methods. Package
validation includes the reorganized guides: the current package contains 39 files.
Native results below retain the dates on which those checks were performed.

## Status at 4 December 2026

| Area                       | Recorded evidence                                                                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JavaScript / configuration | 73 tests passed for the 1.0.1 implementation.                                                                                                                 |
| Static/distribution checks | Lint, strict type checking, formatting, generated outputs, and package validation passed for 1.0.1.                                                           |
| iOS 1.0.1                  | Packed artifact installed/prepared, simulator build passed, removal/recreation/reinstallation passed.                                                         |
| Android                    | APK and 9 Kotlin/Robolectric tests passed for the earlier scoped-ID baseline on 19 November. No new Android native code was added for 1.0.1's capability fix. |
| Swift unit tests           | 7 state/payload/configuration tests passed in the original implementation validation.                                                                         |
| Hosted CI                  | Android SDK setup failure was reported on 4 December. The workflow now calls sdkmanager by its installed path; a successful rerun is not recorded here.       |
| Device delivery / signing  | Not established by these checks.                                                                                                                              |
| npm publication            | Version 1.0.1 remains an unpublished local package.                                                                                                           |

## 4 December: version 1.0.1

All 73 JavaScript/configuration tests passed. Added cases cover empty Debug/Release
entitlements, unrelated capabilities/targets, environment preservation, explicit
production configuration, scoped installation variables, missing files, inherited
signing paths, custom configurations, idempotence, and invalid settings.

Lint, type checking, formatting, generated-file checks, package identity/version
agreement, and package-content checks passed. The original 1.0.1 artifact contained
33 files and excluded Firebase app configuration and credentials; documentation
reorganization can change that file count without changing native behavior.

An extracted copy of the packed artifact installed into a fresh application with
Cordova CLI 13.0.0 and cordova-ios 8.2.0. Repeated prepare verified `com.apple.Push`
and `aps-environment` in both signing files. Removal, platform recreation, reinstall,
and prepare restored that integration successfully.

The iOS simulator build passed with Xcode 27.2, Firebase Apple 13.1.1, and
`CODE_SIGNING_ALLOWED=NO`. The installation fixture reused a local cordova-ios 8.2.0
package and resolvable parser dependencies for offline npm operation, with npm
lifecycle scripts disabled to keep that source package unchanged. Firebase package
resolution and compilation ran in a separate temporary application.

Direct `.tgz` installation attempted a registry lookup in Cordova CLI 13. Installing
the extracted `package` directory succeeded, which is the documented local path.

These checks did not exercise signed-device APNs registration, distribution export,
or actual push delivery. No test push was sent.

## 19 November: scoped plugin ID

The npm name, Cordova XML ID, package.json Cordova ID, and Swift package/product
identity were aligned to `@equeo-legacy/cordova-plugin-firebasemessaging`.

- 63 JavaScript/configuration tests passed, including scoped installation variables.
- Static/generated-file checks and package identity/content validation passed.
- The packed plugin installed with Cordova CLI 13.0.0, Android 15.1.0, and iOS 8.2.0;
  repeated prepare passed.
- Android APK compilation and all 9 Kotlin/Robolectric tests passed with JDK 17 and
  Cordova's Gradle 8.14.2. The iOS simulator build passed with Xcode 27.2.
- Scoped-ID removal succeeded on both platforms. iOS scene and Swift package references
  were removed; recreation/reinstall/prepare passed.

Removal exposed Cordova iOS 8's empty-Podfile quirk. Migration and smoke procedures
therefore recreate the generated iOS platform instead of deleting application-owned
Podfiles. Vitest discovery was restricted to this repository's JavaScript suite to
exclude Xcode dependency checkouts.

## 10 November: initial implementation

The original implementation passed the following checks before the scoped-ID and
iOS capability updates:

| Check                                                              | Result                              |
| ------------------------------------------------------------------ | ----------------------------------- |
| Locked npm installation and generated JS/declarations              | Passed.                             |
| JavaScript bridge/configuration suite                              | 63 passed.                          |
| Swift state/payload/configuration suite                            | 7 passed.                           |
| Kotlin/JUnit/Robolectric suite                                     | 9 passed, no failures or skips.     |
| Strict TypeScript consumer, lint, formatting, package verification | Passed.                             |
| Fresh Android app build                                            | APK built; Kotlin sources compiled. |
| Fresh iOS simulator build                                          | Passed for arm64 and x86_64.        |
| Unpacked-artifact installation and repeated prepare                | Passed on both platforms.           |

Coverage included initial-state reads, warm-launch exclusion, queue ownership and
bounds, concurrent Kotlin receipt, normalization against fixtures, malformed Firebase
configuration, silent-message routing, channel errors, and the selected Firebase
SDK's Android tap PendingIntent/data handling.

The initial validation used Node 24.21.0 / npm 11.19.0, Xcode 27.2 / Swift 6.4.2,
JDK 17.0.19, Robolectric 4.17, and JUnit 4.13.2. These are historical observations;
minimum supported requirements are maintained in [configuration](CONFIGURATION.md).

That run also reported 31 moderate development-tool dependency advisories from
upstream glob/minimatch ranges. This is a historical audit snapshot, not a current
security assessment. No production npm dependencies are declared by the plugin.

## Remaining verification

Complete [device acceptance](DEVICE-TESTS.md) for the application's supported devices,
OS versions, signing profiles, Firebase configuration, and backend messages. Remaining
checks include actual permission prompts, token creation/rotation, APNs registration,
topic delivery, signed archives, and lifecycle behavior on physical devices.

Simulator compilation, unit tests, fixture configuration, and CI setup do not prove
APNs/FCM delivery. Check actual hosted workflow results separately. The retained
deprecated Messaging token methods are documented in the [compatibility audit](../COMPATIBILITY.md#firebase-13--messaging-26-registration-transition).
