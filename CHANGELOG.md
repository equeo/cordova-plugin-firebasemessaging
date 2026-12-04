# Changelog

## 1.0.1 — 4 December 2026 (local package, unpublished)

- Automatically enable the iOS app target's Push Notifications capability during
  installation and prepare, and add missing APNs entitlements to its signing files.
  Preserve unrelated entitlements, capabilities, and signing settings.
- Preserve existing APNs environments by default. Initialize missing environments
  with Xcode's development default; support `FCM_APNS_ENVIRONMENT` for explicit
  development/production signing. Report invalid settings and unresolved custom paths.
- Cover empty entitlements, custom/inherited signing paths, explicit environments,
  unrelated targets, repeated prepare, and platform recreation in validation.

- Use `@equeo-legacy/cordova-plugin-firebasemessaging` as both the npm name and
  Cordova plugin ID, including Swift package/product identity and hook variables.
- Remove the previous `cordova-plugin-equeo-firebasemessaging` ID before reinstalling
  an application that used an earlier checkout.

## 1.0.0

- Initial scoped release preserving the legacy non-Ionic FCM API and payloads.
- Swift/Firebase SPM and Kotlin/Firebase BoM implementations for modern Cordova.
- Automatic validated configuration installation, APNs registration, and Android
  runtime notification permissions.
- Process-local cold-start payloads, non-consuming reads, bounded event buffering,
  and native interaction deduplication.
- Generated CommonJS/declarations, payload fixtures, native state tests, clean
  Cordova smoke builds, CI, migration guide, and framework-free example.
- Supported Messaging token deletion replaces deprecated Instance ID APIs.
