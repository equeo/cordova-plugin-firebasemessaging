# Changelog

[AI:X — EXECUTE](https://0rwx.com/) · [Documentation index](docs/README.md)

Implementation versions below are repository milestones. Version 1.0.1 is prepared
as a local package and has not been published to npm.

## Unreleased

- Call the Android runner's installed `sdkmanager` by its explicit path in GitHub Actions.
- Rewrite the README and documentation into configuration, API, delivery,
  troubleshooting, development, architecture, migration, and validation guides.
- Add the AI:X / EXECUTE disclosure and link to the 0rwx framework.

## 1.0.1 — 4 December 2026

- Enable the iOS app target's Push Notifications capability on installation/prepare.
- Fill missing APNs entitlements and signing-file references while preserving
  unrelated entitlements, capabilities, profiles, and extension targets.
- Preserve existing APNs environments; initialize missing values to `development`
  and support explicit `FCM_APNS_ENVIRONMENT` configuration.
- Report invalid environment settings and unresolved custom signing paths.
- Add coverage for signing paths, environment selection, idempotence, and unrelated targets.
- Align the Cordova plugin and Swift package/product identities with the scoped
  npm name `@equeo-legacy/cordova-plugin-firebasemessaging`.
- Add scoped removal/reinstall checks and restrict Vitest to this plugin's own suite.

Earlier checkouts using `cordova-plugin-equeo-firebasemessaging` must remove that
installation before adding the scoped ID. See [migration](MIGRATION.md).

## 1.0.0 — 10 November 2026

- Initial modern implementation of the legacy non-Ionic `FCM` API.
- Swift/Firebase SPM and Kotlin/Firebase BoM native implementations.
- Validated Firebase configuration copying and automatic APNs registration.
- Android notification permission requests and channel support.
- Process-local cold-start payloads, bounded buffering, and callback deduplication.
- Generated JavaScript/declarations, example app, fixtures, native tests, smoke builds,
  CI workflow, compatibility audit, and device checklist.
- Messaging token deletion in place of obsolete Instance ID APIs.
