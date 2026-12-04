# Implementation delivery

## Local version 1.0.1 — 4 December 2026

This version is prepared for local installation and is not published to npm. The
iOS prepare hook now enables the application target's Push Notifications
capability and fills missing APNs entitlements. It follows the target's signing
file paths, including inherited paths and custom build-configuration names, and
preserves unrelated entitlements, capabilities, and signing settings. Existing
APNs environments are retained unless `FCM_APNS_ENVIRONMENT` explicitly selects
`development` or `production`; missing values use Xcode's development default.
Signing profiles, Apple accounts, and Firebase APNs credentials remain app-owned.

## Architecture

The public TypeScript bridge compiles directly to CommonJS. The singleton, global
FCM, named/default exports, constructor, Promise signatures, events, listener
identity/once/disposal and CustomEvent.detail are preserved. One native callback is
shared by all instances. Both direct EventTarget and helper listeners participate in
a bounded startup drain without replaying already delivered events.

The npm name, Cordova XML ID, package.json Cordova ID, and Swift package/product
identity are all `@equeo-legacy/cordova-plugin-firebasemessaging`. Configuration hooks
read the ID from package metadata. Earlier checkouts used an unscoped Cordova ID;
MIGRATION.md describes removing that installation before adding the scoped one.

Swift separates commands, Firebase configuration validation, a process coordinator,
and queue/initial state. The scene adapter captures a cold-start notification before
Cordova initializes the WebView. Firebase's proxy handles APNs mapping. Existing
notification/messaging delegates are forwarded; a small Swift CDVAppDelegate
extension handles delivered silent notifications without swizzling or class takeover.

Kotlin separates commands, Firebase service, early process/Activity state, payloads,
channels, and a synchronized queue. The existing main Activity handles the legacy
FCM_PLUGIN_ACTIVITY action. No exported tap trampoline or duplicate local notification
is created. Firebase's system notification/PendingIntent behavior is retained.

Each native queue holds 64 events; recent interaction identities are bounded to 128.
Initial payload state is process-local, non-consuming, and independent of event
consumption. WebView recreation detaches bridge ownership without erasing launch
state. SDK token/topic operations complete once and reject on failures/timeouts.

## Files

```text
plugin.xml, Package.swift, package.json, package-lock.json
src/ts/FCMPlugin.ts
src/ios/{FCMPlugin,FCMRuntime,FirebaseConfiguration,NotificationState}.swift
src/android/{FCMPlugin,FCMMessagingService,RuntimeState,EventState,Payload,Channels}.kt
src/android/firebase.gradle
www/FCMPlugin.js, types/FCMPlugin.d.ts
scripts/{configure.js,build.cjs,smoke.cjs,test-swift.cjs,verify-package.cjs}
tests/{javascript,fixtures,ios,android}/
.github/workflows/ci.yml
example/{config.xml,package.json,www/}
README.md, MIGRATION.md, COMPATIBILITY.md, CHANGELOG.md, LICENSE, NOTICE
docs/{VALIDATION,DEVICE-TESTS,IMPLEMENTATION-REPORT}.md
```

## Dependencies and builds

Cordova CLI 13.0.0, iOS 8.x (tested 8.2.0), Android 15.x (tested 15.1.0).
iOS 15+, Firebase Apple 13.1.1 through SPM, Xcode 26.2+ / Swift compiler 6.2.3+.
Actual Apple build used Xcode 27.2 / Swift 6.4.2.
Android API 24+, target/compile 36, Build Tools 36.0.0, Firebase BoM 35.1.0 /
Messaging 26.0.1, Google Services 4.5.0, Kotlin 2.1.21, AGP 8.10.1,
Gradle 8.14.2, JDK 17 (tested 17.0.19). Native tooling is supplied by Cordova.
The distributed plugin has no production npm dependencies.

Both native builds passed in fresh Cordova applications with package contents.
Automated checks passed: **63 JavaScript/configuration, 7 Swift, and 9 Kotlin tests**,
strict TypeScript consumers, lint, formatting, generated outputs, package validation,
and repeated prepare. Full commands and limits are in VALIDATION.md.

## Compatibility and migration

Use the compatibility matrix in COMPATIBILITY.md for every public action.
Flat data and string values remain unchanged; iOS retains aps, Android maps foreground
title/body before overlaying data. wasTapped is always boolean. The legacy click
action remains supported. Modern permission behavior, declared void topic results,
Messaging-only token deletion, and strict cold-start lookup deliberately correct
legacy implementation bugs. Initial lookup and notification events can expose the
same cold-start notification through their two independent APIs.

Remove the legacy plugin ID, remove obsolete native/version/proxy settings, put real
Firebase configs in the Cordova root, and install this package. Recreate old generated
platforms where legacy native files remain. Cordova-global application method calls
need no changes. See MIGRATION.md for commands and TypeScript import identity changes.

For the current unpublished local checkout:

```sh
cordova plugin add /Users/ikki/Desktop/GitHub/cordova-plugin-firebasemessaging
cordova prepare
```

After publishing the release, the normal installation is:

```sh
cordova plugin add @equeo-legacy/cordova-plugin-firebasemessaging
```

## Remaining verification and issues

Complete DEVICE-TESTS.md with actual Firebase/APNs credentials and physical devices.
No real-device delivery or signed archive is claimed. CI is configured but has not
run remotely. Firebase's new FID registration APIs do not preserve existing token
backends, so deprecated methods on the supported Messaging component are retained
as an explicitly documented compatibility exception. Development tooling currently
has upstream glob/minimatch advisories; see VALIDATION.md. Nothing was published or
pushed remotely.
