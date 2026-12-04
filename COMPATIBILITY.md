# Legacy compatibility audit

The current npm name and Cordova plugin ID are both
`@equeo-legacy/cordova-plugin-firebasemessaging`. The JavaScript global `FCM` and
native service `FCMPlugin` remain unchanged. Applications using the former unscoped
ID must remove it before installing the scoped ID; see MIGRATION.md.

Audited https://github.com/equeo/cordova-plugin-fcm-equeo-legacy at
`42a15538401f8047c6570d5d679c52fe906216cc` (package 7.8.0), including
plugin.xml, package.json, compiled www, all src/www, native sources, typings,
scripts, and README. This matrix was recorded before implementation.

| Public method             | Native action             | Legacy behavior                                                                        | Replacement / differences                                                                                             | Tests                                  |
| ------------------------- | ------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| clearAllNotifications     | same                      | void; Android cancels all; iOS resets badge                                            | void; removes delivered notifications, no badge management                                                            | bridge, native smoke                   |
| createNotificationChannel | same                      | Android channel; iOS JS no-op                                                          | same; valid default importance; rejects invalid options                                                               | bridge, Android channels               |
| deleteInstanceId          | same                      | deprecated Instance ID deletion                                                        | deletes default Messaging token only; does not delete shared Installation identity or promise topic/server revocation | bridge, native smoke                   |
| getAPNSToken              | same (iOS only)           | string or absent; Android empty string                                                 | actual hex APNs token; rejects if unavailable; Android empty string                                                   | bridge, native smoke                   |
| getInitialPushPayload     | same                      | first stored payload, non-consuming; incorrectly includes warm taps/background receipt | non-consuming cold-start tap only, null for normal start                                                              | bridge, native state                   |
| getToken                  | same                      | string; iOS indefinite polling; Android error object                                   | string; SDK completion and actionable failure                                                                         | bridge                                 |
| hasPermission             | same                      | iOS boolean/undefined when undecided; Android 0/1 converted to boolean                 | strict boolean; actual authorization, provisional allowed; undecided false                                            | bridge, native permissions             |
| requestPushPermission     | same                      | iOS args [timeout=10, interval=0.3]; Android JS resolves true                          | same signature/serialization; obsolete options ignored; Android runtime permission                                    | bridge, native smoke                   |
| subscribeToTopic          | same                      | declared void; iOS actually returns topic; did not await SDK                           | void after SDK succeeds; SDK errors reject                                                                            | bridge                                 |
| unsubscribeFromTopic      | same                      | as above                                                                               | void after SDK succeeds; SDK errors reject                                                                            | bridge                                 |
| onNotification            | startJsEventBridge        | notification CustomEvent.detail, once/dispose, no replay                               | same; bounded native and startup JS buffers                                                                           | bridge, payload fixtures, native state |
| onTokenRefresh            | startJsEventBridge        | tokenRefresh CustomEvent.detail, once/dispose                                          | same; independent listeners, shared native bridge                                                                     | bridge, native state                   |
| eventTarget               | ready, startJsEventBridge | element EventTarget; JSON string [name, detail]                                        | same events/encoding, one bridge per JS runtime                                                                       | bridge                                 |

## Payload rules observed in source

Android service puts notification title/body at the top level, then overlays string
data fields. Tap Activity copies all intent extras flat, including Firebase metadata.
iOS preserves all userInfo (including aps), and fills absent title, subtitle, body,
badge from UNNotificationContent. Neither platform nests custom data. The new plugin
always sets a boolean wasTapped from the actual interaction (legacy custom data could
overwrite it). Android system tap intents may omit notification title/body; the SDK
only guarantees data extras. The plugin cannot recover fields Firebase did not include.

The legacy service automatically subscribed to android/all; iOS subscribed to ios/all
on registration and activation. These implicit topics are retained once at startup;
failures are reported in native logs without failing unrelated explicit API calls.

## Discrepancies and deliberate corrections

The README calls initial payload the message opening the app; native code stored the
first warm tap and sometimes ordinary background receipt. Cold-start-only behavior is
required here. Legacy README promises global token revocation and some commands report
success before SDK completion; the replacement follows supported SDK semantics instead.
Runtime exports were a CommonJS singleton, while declarations advertised named/default
FCM plus a constructible FCMPlugin. Both forms are supported without creating extra
native registrations. No Ionic entry points are supplied.

Notification banners are suppressed in foreground for this plugin's remote messages.
No background JS execution, silent push delivery, late-listener durable inbox, or
terminated-app delivery is guaranteed. See README and docs/DEVICE-TESTS.md.

## Firebase 13 / Messaging 26 registration transition

Compiling the exact selected SDKs revealed that token-based `token`, `deleteToken`,
and token-refresh callbacks are now deprecated **methods on the supported Messaging
component**. Their replacements register Firebase Installation IDs and are not a
semantics-preserving substitute for existing HTTP v1 `message.token` backends.
Firebase Apple 13.1.1 explicitly rejects register/unregister unless its new
Installation-ID mode is enabled. This plugin keeps that mode disabled and uses the
still-available Messaging token path. It never links the obsolete Firebase Instance
ID SDK. This is an unavoidable exception to eliminating every deprecated method
while simultaneously requiring these SDK versions and unchanged token semantics.
A future FID-based release requires a separately agreed backend/API migration.

Source: Firebase's selected SDK headers/implementation, notably
[Apple FIRMessaging.h](https://github.com/firebase/firebase-ios-sdk/blob/13.1.1/FirebaseMessaging/Sources/Public/FirebaseMessaging/FIRMessaging.h)
and [Android Messaging sources](https://github.com/firebase/firebase-android-sdk/tree/main/firebase-messaging).
