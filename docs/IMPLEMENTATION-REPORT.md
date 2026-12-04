# Architecture and native integration

[AI:X — EXECUTE](https://0rwx.com/) · [Documentation index](README.md)

The plugin preserves the legacy `FCM` surface while separating JavaScript commands,
platform integration, notification state, and Firebase operations. See
[validation](VALIDATION.md) for what has actually been exercised.

## JavaScript bridge

`src/ts/FCMPlugin.ts` compiles into the distributed CommonJS entry and declarations.
The global singleton, default/named exports, and constructible `FCMPlugin` share one
native bridge. Native commands use the service name `FCMPlugin`.

Notification and token events use `CustomEvent.detail`. Helper subscriptions and
direct EventTarget listeners participate in bounded startup buffering. Listener
identity, disposal, `once`, and abort handling prevent duplicate JS registrations
without claiming transport-level exactly-once delivery.

## iOS runtime

The Swift sources in `src/ios` separate command handling, Firebase configuration
validation, notification state, and `FCMRuntime`. The runtime survives Cordova plugin
or WebView recreation within the process. It configures the default Firebase app
when needed and retains an already configured default app.

The generated host `SceneDelegate` derives from `FCMSceneDelegate`, which captures
`UIScene.ConnectionOptions.notificationResponse` before Cordova initializes the
WebView. Custom `willConnectTo` overrides must call `super`. Unsupported custom
superclass hierarchies fail with integration guidance rather than being replaced.

Firebase's supported AppDelegate proxy handles APNs-token mapping. The plugin's
notification coordinator forwards to notification/messaging delegates installed
before it, including local-notification callbacks. Remote foreground presentation
is suppressed. A later delegate replacement must forward callbacks or it can
prevent this plugin from seeing events. The plugin does not repeatedly take over
delegates or add its own swizzling.

A Swift extension supplies Cordova's otherwise-unimplemented remote-fetch callback
for delivered silent messages. A custom AppDelegate implementation of that selector
must forward delivered payloads to
`FCMRuntime.shared.backgroundReceipt(_:background:)` and finish the OS callback.
Competing extensions for the same selector need a single owner and explicit
forwarding. Background receipt does not imply background JavaScript execution.

## Android runtime

The Kotlin sources in `src/android` separate commands, Firebase service handling,
early process/activity state, payload normalization, channels, and synchronized
event state. A startup provider and Activity callbacks establish process launch
state before the Cordova bridge attaches.

The existing main Activity receives `FCM_PLUGIN_ACTIVITY` taps. Firebase owns system
notification/PendingIntent creation. The plugin does not introduce an exported tap
trampoline or post duplicate local notifications. See [delivery](DELIVERY.md) for
payload availability and identity rules.

## State and command completion

Native events are queued up to 64 entries. Recent interaction identities are bounded
to 128 entries. Receipt and tap remain separate interactions. Initial payload is
process-local and non-consuming; bridge recreation detaches ownership without
erasing launch state. The JavaScript startup queue also holds up to 64 events.

Token/topic commands wait for SDK completion, complete their callback once, and
reject on errors or a 60-second timeout. The underlying SDK may still complete an
operation after the plugin's timeout. No event queue is persisted to disk.

## Installation and preparation

`plugin.xml` declares native registration and Cordova hooks. `Package.swift` supplies
the iOS library and pinned Firebase dependency; Cordova adapts its Cordova package
dependency to the host. Android's Gradle fragment declares Messaging through the
pinned BoM, leaving Cordova in control of AGP, Kotlin, and the Gradle wrapper.

`scripts/configure.js` validates/copies Firebase configuration, applies supported
Cordova build preferences, adapts the scene integration, and enables iOS push
capability and missing APNs entitlements. It uses Cordova/platform-owned parsers,
so the plugin needs no production npm dependencies. Its writes are idempotent.

Removal restores the generated scene import/superclass but retains shared Firebase
resources, build preferences, capability, and entitlements. Application owners
review those retained settings when removing Firebase entirely.

## Source map

| Location                                                           | Responsibility                                                  |
| ------------------------------------------------------------------ | --------------------------------------------------------------- |
| `src/ts`, `www`, `types`                                           | Authored bridge and generated distribution.                     |
| `src/ios`                                                          | Swift commands, runtime, configuration, state, normalization.   |
| `src/android`                                                      | Kotlin commands, Firebase service, lifecycle, channels, state.  |
| `scripts/configure.js`                                             | Consuming-project integration.                                  |
| `scripts/smoke.cjs`, `scripts/test-swift.cjs`                      | Temporary native applications and tests.                        |
| `tests/javascript`, `tests/ios`, `tests/android`, `tests/fixtures` | Bridge, hooks, state, payload, and native integration coverage. |
| `example`                                                          | Framework-free Cordova application.                             |

The selected Firebase SDKs' token APIs are deprecated in favor of a different
registration model. Retaining those methods is an explicit [compatibility decision](../COMPATIBILITY.md#firebase-13--messaging-26-registration-transition),
not use of the obsolete Firebase Instance ID component.
