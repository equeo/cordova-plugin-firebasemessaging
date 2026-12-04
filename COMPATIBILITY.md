# Legacy API compatibility

[AI:X — EXECUTE](https://0rwx.com/) · [Documentation index](docs/README.md)

The reference implementation was audited from
[equeo/cordova-plugin-fcm-equeo-legacy](https://github.com/equeo/cordova-plugin-fcm-equeo-legacy)
at commit `42a15538401f8047c6570d5d679c52fe906216cc` (package 7.8.0), including its
JavaScript, declarations, native sources, plugin metadata, scripts, and README.

The current npm package and Cordova plugin ID are both
`@equeo-legacy/cordova-plugin-firebasemessaging`. The global `FCM`, native service
`FCMPlugin`, and supported method names remain. The earlier unscoped replacement ID
requires removal before reinstallation; see [migration](MIGRATION.md).

## Public surface

| API                                        | Preserved contract                                                  | Deliberate correction or limit                                                           |
| ------------------------------------------ | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `getToken()`                               | Promise returning the Messaging token.                              | Uses SDK completion; unavailable tokens and errors reject.                               |
| `getAPNSToken()`                           | Actual iOS APNs hex string; empty string on Android.                | iOS rejects while registration is unavailable.                                           |
| `hasPermission()`                          | Promise of a boolean.                                               | Real authorization; undetermined iOS state is false.                                     |
| `requestPushPermission(options?)`          | Legacy argument shape and serialization.                            | Android 13+ runtime prompt; obsolete iOS polling settings are ignored.                   |
| `deleteInstanceId()`                       | Method name and Promise shape.                                      | Deletes the default Messaging token, not shared Installation identity or server records. |
| `subscribeToTopic`, `unsubscribeFromTopic` | Topic strings and declared `Promise<void>`.                         | Wait for SDK completion; no incidental legacy iOS topic-string return.                   |
| `getInitialPushPayload()`                  | Notification payload or null; repeated reads.                       | Strict process cold-start lookup; warm taps/background receipt cannot populate it.       |
| `clearAllNotifications()`                  | Clears delivered notifications.                                     | Does not additionally reset the iOS badge.                                               |
| `createNotificationChannel(config)`        | Android channel configuration; iOS no-op.                           | Validates options/resources and reports errors.                                          |
| `onNotification`, `onTokenRefresh`         | Helper callbacks, `once`, independently disposable subscriptions.   | Bounded startup buffering; no replay after drain.                                        |
| `eventTarget`                              | `notification` / `tokenRefresh` CustomEvents with `detail`.         | Direct listeners share startup buffering with helpers.                                   |
| Module exports                             | CommonJS singleton, named/default `FCM`, constructible `FCMPlugin`. | All instances share the native bridge; no Ionic-specific entry points.                   |

See the [API reference](docs/API.md) for signatures, channel options, and examples.

## Payload and lifecycle

Custom data remains flat and string values remain strings. iOS preserves `aps` and
other `userInfo` fields. Android maps foreground title/body before overlaying custom
data. The plugin reserves `wasTapped` and always writes the actual boolean
interaction value; legacy custom data could overwrite it.

The old native code could store a first warm tap or ordinary background receipt as
an initial payload despite describing initial lookup as the message opening the
app. This replacement limits it to the process's notification-caused cold start.
Events and initial lookup remain independent and may expose that same message.

The legacy Android click action `FCM_PLUGIN_ACTIVITY` and implicit startup topic
requests (`android`/`all`, `ios`/`all`) are retained. Background Android tap display
fields depend on what Firebase includes. Remote foreground presentation is suppressed.
No durable inbox, background JavaScript, or terminated-app delivery is promised.
Details are in [delivery](docs/DELIVERY.md).

## Firebase 13 / Messaging 26 registration transition

The selected Firebase Apple 13.1.1 and Android Messaging 26.0.1 SDKs still provide
token registration, deletion, and refresh callbacks while marking those methods
deprecated in favor of Firebase Installation ID registration. This plugin uses the
supported **Messaging component's token path**, never the obsolete Instance ID SDK.

That choice preserves the existing backend's HTTP v1 `message.token` addressing.
The replacement APIs use a different registration model and cannot be substituted
without a backend/API migration. Keep `FirebaseMessagingInstallationIdEnabled` and
the corresponding Android FID registration mode disabled for this release. A future
FID migration needs separate application/backend design and validation.

This is an explicit exception to removing all deprecated method calls. It is not
a claim that token APIs are the preferred design for a new backend. The selected
SDK's [Apple header](https://github.com/firebase/firebase-ios-sdk/blob/13.1.1/FirebaseMessaging/Sources/Public/FirebaseMessaging/FIRMessaging.h)
and the [Android Messaging sources](https://github.com/firebase/firebase-android-sdk/tree/main/firebase-messaging)
are the upstream references; the [validation record](docs/VALIDATION.md) identifies
the SDK versions actually compiled.
