# @equeo-legacy/cordova-plugin-firebasemessaging

Firebase Cloud Messaging for modern Cordova applications. Preserves the vanilla
legacy `FCM` API with a TypeScript/CommonJS bridge, Swift on iOS and Kotlin on Android.
No Ionic, Angular, RxJS, Analytics, bundler, or application TypeScript build is required.

## Supported versions

| Component                            | Release configuration                                                 |
| ------------------------------------ | --------------------------------------------------------------------- |
| Cordova CLI                          | 13.x; Node 22.14+ (Node 24 LTS recommended)                           |
| cordova-ios                          | 8.x; installation/build verified with 8.2.0                           |
| iOS                                  | 15+                                                                   |
| Firebase Apple SDK                   | exactly 13.1.1; FirebaseCore and FirebaseMessaging via SPM            |
| Apple tools                          | Xcode 26.2+, Swift compiler 6.2.3+; plugin uses Swift 5 language mode |
| cordova-android                      | 15.x; installation/build verified with 15.1.0                         |
| Android                              | API 24+; target/compile API 36, Build Tools 36.0.0                    |
| Firebase Android                     | BoM 35.1.0, Messaging 26.0.1                                          |
| Google Services                      | 4.5.0, applied through Cordova preferences                            |
| Android tools supplied by Cordova 15 | Kotlin 2.1.21, AGP 8.10.1, Gradle 8.14.2, JDK 17                      |

Version baselines were checked against official [Cordova Android requirements](https://cordova.apache.org/docs/en/latest/guide/platforms/android/),
[Cordova iOS SPM integration](https://cordova.apache.org/docs/en/latest/guide/platforms/ios/plugin.html#supporting-swift-package-manager-spm),
[Firebase Apple release notes](https://firebase.google.com/support/release-notes/ios),
and [Firebase Android release notes](https://firebase.google.com/support/release-notes/android).
See [validation results](docs/VALIDATION.md) for the tools actually exercised.
Later Cordova major releases require new validation and are excluded by the plugin engines.

The selected Firebase SDKs now deprecate token-based registration methods in favor
of Firebase Installation ID registration. This release deliberately uses their
still-supported **Messaging token** path to preserve existing HTTP v1 `message.token`
backends. No deprecated Instance ID component is used. Do not enable
`FirebaseMessagingInstallationIdEnabled` / the equivalent Android FID registration
mode; those change backend addressing semantics. See the [compatibility exception](COMPATIBILITY.md#firebase-13--messaging-26-registration-transition).

## Install

Version **1.0.1** is an unpublished local package. Use this checkout or extract the
supplied tarball and install its `package` directory. Registry installation commands
in this guide apply only after a future publication.

Create Firebase Android/iOS applications whose package/bundle IDs exactly match
Cordova's `config.xml`. Download their Firebase configurations to the Cordova root:

```text
my-app/
  config.xml
  google-services.json
  GoogleService-Info.plist
  www/
```

```sh
cordova plugin add /absolute/path/to/cordova-plugin-firebasemessaging
cordova platform add android@15.1.0
cordova platform add ios@8.2.0
cordova prepare
```

Only the file for the platform being prepared is required. Installing before adding
platforms is supported. Missing, malformed, or mismatched configuration fails prepare
with the source path and an actionable message. Configuration is never downloaded or
generated for you. Do not place these files in `www`.

For a tarball, extract it first, then use `cordova plugin add /absolute/path/to/extracted/package`.
The Cordova XML ID and npm package name are both
`@equeo-legacy/cordova-plugin-firebasemessaging`. An earlier checkout used the XML ID
`cordova-plugin-equeo-firebasemessaging`; remove that ID before installing this one
(see MIGRATION.md).

Optional paths, resolved against the Cordova project root (absolute paths also work):

```xml
<platform name="android">
  <preference name="FCM_ANDROID_CONFIG_FILE" value="environments/staging/google-services.json" />
</platform>
<platform name="ios">
  <preference name="FCM_IOS_CONFIG_FILE" value="environments/staging/GoogleService-Info.plist" />
</platform>
<preference name="deployment-target" value="15.0" />
```

The same path names can be passed as `--variable` during plugin installation; saved
Cordova plugin variables remain effective on later prepare. Application preferences
win over install variables. `ANDROID_DEFAULT_NOTIFICATION_ICON` remains supported:

```sh
cordova plugin add @equeo-legacy/cordova-plugin-firebasemessaging --variable ANDROID_DEFAULT_NOTIFICATION_ICON=@drawable/notification_icon
```

Supply that drawable through Cordova resource files. Use an Android monochrome small
notification icon. Notification channels require Android 8/API 26; on API 24–25 the
channel command validates options and then resolves without creating a channel.

### What preparation changes

The idempotent hook copies Android configuration to `platforms/android/app/google-services.json`.
It copies the iOS plist once to `platforms/ios/App/Resources/GoogleService-Info.plist`
and adds a bundle resource reference. It enables Kotlin and Google Services using
Cordova's `GradlePluginKotlinEnabled`, `GradlePluginGoogleServicesEnabled`, and
`GradlePluginGoogleServicesVersion` preferences in application `config.xml`. It does
not replace the wrapper, AGP, or Kotlin version.

On iOS the generated `SceneDelegate` derives from `FCMSceneDelegate`, which captures
`UIScene.ConnectionOptions.notificationResponse` before calling Cordova's scene
implementation. This is necessary because Cordova 8 has no plugin callback carrying
that launch response. Existing methods are preserved; custom overrides must call
`super`. A custom superclass hierarchy fails with integration instructions instead
of being overwritten. Recreating platforms reinstalls the integration. The removal hook restores this
inheritance/import. Shared Kotlin/Google Services preferences and Firebase resources
are retained for other plugins; remove them yourself if no longer needed.

### iOS APNs and signing

Since 1.0.1, installation and `cordova prepare ios` enable **Push Notifications**
on the Xcode application target and add `aps-environment` to the entitlements files
selected by that target's build configurations. Custom paths, unrelated entitlements,
other capabilities, signing settings, and extension targets are preserved. Missing
entitlements files and signing-file references are created when needed.

Existing APNs environment values are preserved. Missing values start as
`development`, matching Xcode's initial capability setup; distribution signing/export
selects the final environment from the provisioning profile. For manual production
signing, or to explicitly manage the environment through Cordova, set:

```xml
<platform name="ios">
  <preference name="FCM_APNS_ENVIRONMENT" value="production" />
</platform>
```

This preference accepts `development` or `production` and overrides existing values
on prepare. Without it, existing Xcode build-setting expressions are also retained.
Unresolvable signing-file paths and invalid entitlement settings fail with an
actionable error. The capability and entitlements are retained on plugin removal
because other notification plugins or app code may still need them.

Enable push on the Apple App ID and use a provisioning profile that includes the
matching APNs entitlement. The plugin does not create or alter signing identities,
Apple accounts, provisioning profiles, or server credentials. Automatic signing in
Xcode can update the App ID/profile when your account has the required access.
Upload your APNs key (or certificate) to Firebase's Cloud Messaging settings. Never
ship an APNs private key in the app. Remote notification background mode is added
through Cordova metadata, but background/silent delivery remains subject to iOS.

Keep Firebase's supported AppDelegate proxy enabled. Remove the legacy plugin's
`FirebaseAppDelegateProxyEnabled=false`. The plugin configures the default Firebase
app if necessary, registers with APNs automatically, and uses the Firebase proxy's
APNs-token mapping. An already configured default Firebase app is retained.

The notification coordinator forwards callbacks to the notification/messaging
delegates installed before it. Local notifications are forwarded without plugin
normalization. Remote foreground presentation is suppressed even if the preceding
delegate requests a banner. Another plugin that replaces either delegate **after**
initialization must forward its callbacks or it can prevent delivery. Universal
coexistence with delegate-replacing plugins is not guaranteed; this plugin does not
poll, swizzle, or repeatedly take over delegates. A Swift extension on Cordova 8's `CDVAppDelegate` receives its otherwise-unimplemented
remote-fetch callback. Delivered content-available messages without an alert are
buffered with `wasTapped:false`; visible messages stay on the notification-center
path to avoid duplicate callbacks. A custom AppDelegate override must forward to
`FCMRuntime.shared.backgroundReceipt(_:background:)` and complete the OS callback.
Another extension implementing that same selector cannot be universally composed;
use one owner and explicit forwarding. This adds no swizzling or background JS guarantee.

## JavaScript API

Use after `deviceready`. Register listeners early:

```js
document.addEventListener('deviceready', async () => {
  const subscription = FCM.onNotification((payload) => {
    console.log(payload.wasTapped, payload.customId, payload);
  });
  FCM.onTokenRefresh((token) => console.log('new token', token));
  const initial = await FCM.getInitialPushPayload();
  console.log('launch notification', initial);
  const permission = await FCM.requestPushPermission();
  console.log('notification permission', permission);
  // On iOS, permission completion does not mean APNs registration has completed.
  // The token-refresh listener above receives the token when registration finishes.
  await FCM.subscribeToTopic('news');
  // Later: subscription.dispose();
});
```

| Method                               | Result / behavior                                                                                                                                                         |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getToken()`                         | `Promise<string>`; current default Firebase Messaging token; SDK errors reject                                                                                            |
| `getAPNSToken()`                     | `Promise<string>`; actual lowercase APNs hex on iOS, rejects if not registered yet; `""` on Android                                                                       |
| `hasPermission()`                    | `Promise<boolean>`; actual authorization, false if denied/undetermined; iOS provisional/ephemeral count as allowed                                                        |
| `requestPushPermission(options?)`    | `Promise<boolean>`; requests iOS alert/sound/badge authorization, or Android 13+ POST_NOTIFICATIONS; lower Android versions return current app notification authorization |
| `getInitialPushPayload()`            | `Promise<INotificationPayload \| null>`; non-consuming current cold-start notification                                                                                    |
| `subscribeToTopic(topic)`            | `Promise<void>` after SDK completion                                                                                                                                      |
| `unsubscribeFromTopic(topic)`        | `Promise<void>` after SDK completion                                                                                                                                      |
| `deleteInstanceId()`                 | `Promise<void>`; deletes the default Messaging registration token through the supported SDK                                                                               |
| `clearAllNotifications()`            | `Promise<void>`; removes delivered notifications from the application's notification center/tray                                                                          |
| `createNotificationChannel(config)`  | `Promise<void>`; Android channel creation; successful no-op on iOS                                                                                                        |
| `onNotification(callback, options?)` | Receives payload; returns independently disposable `{ dispose() }`                                                                                                        |
| `onTokenRefresh(callback, options?)` | Receives token string; returns independently disposable `{ dispose() }`                                                                                                   |
| `eventTarget`                        | Readonly `EventTarget`; events named `notification` and `tokenRefresh` carry their value in `CustomEvent.detail`                                                          |

Both listeners support `{ once: true }`. Multiple listeners share one native event
bridge per JavaScript runtime. Constructing `FCMPlugin` also shares that bridge and
EventTarget. Disposing one listener never removes another. Direct `eventTarget` listeners participate in the same bounded startup drain and
retain DOM listener identity, capture, once, and AbortSignal behavior. Events already
delivered are never replayed to a later listener. SDK operation failures reject with an
actionable native error; errors are preserved by the bridge. Token and topic operations
time out after 60 seconds; a timeout does not cancel SDK work or prove it failed remotely.

`IRequestPushPermissionOptions` retains `{ ios9Support?: { timeout?: number, interval?: number } }`.
These fields are accepted and serialized for compatibility; modern native platforms
ignore them. iOS 9 is unsupported. Android system-wide app notification restrictions
are included in `hasPermission`; individual channel blocks and focus/Do Not Disturb
are not a global authorization status. A previously denied permission may require
application Settings; calling the method cannot override the user's decision.

`deleteInstanceId()` no longer uses Instance ID. It deletes **only** the default
Messaging token, leaving the shared Firebase Installation identity untouched so other
Firebase users are not disrupted. A new token may be generated by `getToken()` or
SDK auto-initialization. It does not guarantee deletion of backend records, global
revocation, or topic unsubscription. Explicitly unsubscribe topics and update your
backend when required. Legacy automatic topics `ios`/`android` and `all` are retained
at initialization; automatic subscription errors appear in native logs.

Topics use 1–900 characters from `a-z A-Z 0-9 - _ . ~ %`, without `/topics/`.
The plugin has no local scheduling, badge, action-button, or persistent inbox API.

### TypeScript

Declarations are generated and distributed alongside the compiled JavaScript:

```ts
import FCM, {
  FCM as namedFCM,
  FCMPlugin,
  type INotificationPayload,
  type IChannelConfiguration,
  type IRequestPushPermissionOptions,
  type IDisposable,
} from '@equeo-legacy/cordova-plugin-firebasemessaging';
```

The CommonJS module returns the singleton as in the legacy plugin, and also exposes
named/default `FCM` and `FCMPlugin` exports matching the legacy declarations. Loading
it requires a Cordova browser environment. Vanilla Cordova applications normally use
the global, with a type-only import or `/// <reference types="@equeo-legacy/cordova-plugin-firebasemessaging" />`.
There is no ESM-only distribution or bundler requirement.

### Notification channels

```js
await FCM.createNotificationChannel({
  id: 'news',
  name: 'News',
  description: 'News updates',
  importance: 'high',
  visibility: 'private',
  lights: true,
  vibration: true,
  sound: 'news_sound',
});
```

`id` and `name` are required. `importance`: `none|min|low|default|high` (default:
`default`); `visibility`: `public|private|secret` (default: `private`). `description`,
`sound`, `lights`, and `vibration` are optional. Custom sound must be a valid resource
name without an extension, installed under `res/raw`; a missing resource rejects.
Existing channel behavior is controlled by Android and the user; recreating a channel
does not override its immutable importance/sound or user settings. Send the channel
ID with Firebase `android.notification.channel_id`.

## Payloads and lifecycle

```ts
interface INotificationPayload {
  wasTapped: boolean;
  [key: string]: any;
}
```

Custom data stays flat, unknown fields stay present, and FCM data strings remain
strings. Android foreground notification title/body are mapped to top-level fields;
custom data of the same name wins. iOS preserves `userInfo` and `aps`, filling absent
title/subtitle/body/badge from notification content. `wasTapped` always reflects the
actual interaction, overriding custom data with the same reserved name.

A compatible Firebase HTTP v1 message is:

```json
{
  "message": {
    "token": "DEVICE_FCM_TOKEN",
    "notification": {
      "title": "Example notification",
      "body": "Hello from Firebase"
    },
    "data": { "customId": "123", "type": "message" },
    "android": { "notification": { "click_action": "FCM_PLUGIN_ACTIVITY" } }
  }
}
```

The legacy `FCM_PLUGIN_ACTIVITY` action resolves directly to Cordova's existing main
activity. No extra exported tap activity/service is introduced. Firebase constructs
the system notification and its PendingIntent; the plugin does not create a second
notification or mutable PendingIntent. Standard launcher taps without click_action
are also supported. Firebase supplies background tap intent data but may omit
notification title/body. Include those in `data` if the application needs them on
Android taps. Treat all received payload fields as untrusted input.

| State                   | Behavior                                                                                       |
| ----------------------- | ---------------------------------------------------------------------------------------------- |
| Foreground receipt      | One notification event, `wasTapped:false`; no extra banner/local notification                  |
| Background notification | OS/Firebase displays it; plugin does not display a duplicate                                   |
| Warm background tap     | Event with `wasTapped:true`; does not change initial payload                                   |
| Cold-start tap          | Captured before WebView startup; initial payload and notification event are independent        |
| Normal cold start       | Initial payload is `null` even after later messages/taps                                       |
| Data-only / silent      | Platform-dependent receipt; never interpreted as a tap merely because it arrived in background |

`getInitialPushPayload()` returns the notification causing **this process's cold
start**. A process started by an ordinary background message has no initial tap. Repeated reads return the same value without consuming it. Foreground
messages and later warm taps cannot populate it. Plugin/WebView recreation preserves
process state; a new process starts empty. Nothing is persisted to disk.

Using both initial lookup and events intentionally exposes the same cold-start
notification twice through **two different APIs**. Applications choosing to handle
both should coordinate their own business action (for example by a server message
ID). Native processing deduplication does not remove the initial lookup value.

The native buffer holds 64 events in arrival order and drops the oldest on overflow.
A JavaScript startup buffer of 64 waits for the first listener of each event type;
listeners registered synchronously see that drain together. Already drained events
are not replayed to late listeners. Native interaction identities are remembered for
128 entries; receive and tap are separate interactions. Android receipt deduplication
uses Firebase message ID/sent time/sender when available; tap processing uses an
identity attached to that Intent. iOS uses the Firebase message ID for receipt when available (otherwise the
delivered request ID/time); taps use delivered request ID/time and interaction kind. Messages without identities cannot be deduplicated across distinct callbacks.
This is a bounded best effort against duplicate native processing, not exactly-once
transport or a durable inbox.

No push delivery, background JavaScript, silent push execution, or terminated-app
receipt is guaranteed. Force-stop, user restrictions, offline devices, APNs/FCM
policy, process death, and buffer overflow can prevent receipt. These are not retry
queues. The standard HTTP v1/AndroidConfig notification/data path is covered;
Firebase's separate AndroidConfigV2 delivery model is outside this compatibility API.

## Troubleshooting and development

- Missing/mismatched config: download the correct Firebase app file, check the
  selected override and bundle/package ID, then `cordova prepare <platform>`.
- iOS APNs token unavailable: verify signed Push Notifications capability,
  provisioning, APNs key in Firebase, device connectivity, and Firebase proxy flag.
  Retry after OS registration; notification permission and APNs token readiness are
  separate states. Simulator compilation does not prove APNs delivery.
- iOS events missing with other plugins: check notification/messaging delegate
  replacement and custom SceneDelegate overrides calling `super`.
- Android notifications blocked: request runtime permission on API 33+, check app
  notification Settings and the individual channel. FCM token availability is not
  notification permission.
- Native dependency conflicts: remove legacy Firebase/CocoaPods/IID/Gradle overrides,
  recreate generated platforms, and inspect other Firebase plugins for compatible
  pins. A dependency resolution conflict is an error, not a reason to silently
  select a different SDK version.

```sh
npm ci
npm run build
npm test
npm run lint
npm run typecheck
npm run format:check
npm run check:generated
npm pack --dry-run
npm run test:native:swift             # macOS/Xcode: pure state/payload tests
node scripts/smoke.cjs android --build # Android SDK + JDK 17 + Gradle on PATH
node scripts/smoke.cjs ios --build     # Xcode 26.2+
```

Add `--verify-remove` to a smoke command to verify removal by the scoped ID,
restoration of the iOS scene adapter, and successful reinstallation. This recreates
the generated iOS platform to avoid Cordova's empty-Podfile removal quirk (see
MIGRATION.md). CI includes this check for both native platforms.

Smoke scripts generate **nonfunctional build fixtures** in a temporary application;
they cannot test delivery. Never copy those into production. The [example](example/)
uses no frontend framework. Copy your real configuration files into its root before
installing platforms/plugin. See [migration](MIGRATION.md), [API audit](COMPATIBILITY.md),
and the [device checklist](docs/DEVICE-TESTS.md).
