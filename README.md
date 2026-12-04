# Firebase Messaging for Cordova

[![AI:X EXECUTE](https://img.shields.io/badge/AI-EXECUTE-grey?style=flat&logoSize=auto&labelColor=13171f)](https://0rwx.com/)

`@equeo-legacy/cordova-plugin-firebasemessaging` brings Firebase Cloud Messaging to
Cordova with Swift on iOS, Kotlin on Android, and the legacy vanilla JavaScript
`FCM` API. It supports token registration, notification events, notification taps,
topics, permissions, and Android notification channels.

**Version 1.0.1 is prepared for local installation and has not been published to
npm.** iOS uses Swift Package Manager. No Ionic, Angular, RxJS, or application
TypeScript build is required.

## AI disclosure

**AI:X — EXECUTE**, using the [0rwx framework](https://0rwx.com/). This plugin and
its documentation were generated with OpenAI Codex under human direction. The
label describes AI involvement; it does not certify correctness or device
compatibility. See the [validation record](docs/VALIDATION.md) for completed checks
and the [device checklist](docs/DEVICE-TESTS.md) for remaining verification.

## Requirements

| Component             | Supported baseline                                           |
| --------------------- | ------------------------------------------------------------ |
| Cordova CLI / Node.js | Cordova 13.x; Node.js 22.14+                                 |
| iOS                   | cordova-ios 8.x, iOS 15+, Xcode 26.2+, Swift compiler 6.2.3+ |
| Android               | cordova-android 15.x, API 24+, JDK 17                        |
| Android build SDK     | Platform 36 and Build Tools 36.0.0                           |

Native builds have been exercised with cordova-ios 8.2.0 and cordova-android
15.1.0. The plugin pins Firebase Apple 13.1.1 and Firebase Android BoM 35.1.0.
See [configuration](docs/CONFIGURATION.md) for the full dependency matrix.

## Install

Create Firebase apps with the same bundle/package IDs as your Cordova app. Put the
configuration files for your target platforms beside the app's `config.xml`:

```text
my-app/
  config.xml
  GoogleService-Info.plist
  google-services.json
  www/
```

Run these commands from the Cordova application directory. Add only the platforms
you need; omit a platform-add command if that supported platform is already present.

```sh
cordova plugin add /absolute/path/to/cordova-plugin-firebasemessaging
cordova platform add ios@8.2.0
cordova platform add android@15.1.0
cordova prepare
```

For a local `.tgz`, extract it first and install the extracted `package` directory.
Direct tarball installation attempted a registry lookup in the tested Cordova CLI.
The npm package name and Cordova plugin ID are both
`@equeo-legacy/cordova-plugin-firebasemessaging`.

Upgrading an existing app? Follow [migration](MIGRATION.md), particularly when
removing the earlier unscoped plugin ID or recreating a generated iOS platform.

### iOS setup

Installation and prepare enable the Xcode app target's **Push Notifications**
capability and fill missing APNs entitlements. You still need push enabled on the
Apple App ID, a matching provisioning profile, and an APNs key or certificate in
Firebase's Cloud Messaging settings.

Existing APNs environment values are preserved. Missing values default to
`development`; explicit manual signing can use the `FCM_APNS_ENVIRONMENT`
preference. Keep Firebase's AppDelegate proxy enabled. See
[iOS signing and APNs](docs/CONFIGURATION.md#ios-signing-and-apns).

## Use the plugin

Use `FCM` after `deviceready`. Register listeners before asynchronous setup so they
can receive buffered startup events and token changes.

```js
document.addEventListener('deviceready', async () => {
  FCM.onNotification((payload) => {
    console.log(
      payload.wasTapped ? 'Notification opened' : 'Notification received',
      payload,
    );
  });

  FCM.onTokenRefresh((token) => {
    // Send this token to your application's backend.
    console.log('FCM token changed', token);
  });

  try {
    console.log('Initial notification', await FCM.getInitialPushPayload());
    console.log('Notifications allowed', await FCM.requestPushPermission());
    console.log('Current FCM token', await FCM.getToken());
  } catch (error) {
    // On iOS, APNs registration may still be pending. The refresh listener
    // receives a token when registration completes; inspect other errors too.
    console.error('FCM setup', error);
  }
});
```

Save the current token on your backend and update it when `onTokenRefresh` fires.
On iOS, permission completion does not mean APNs registration has completed.
`getToken()` can reject until Firebase has an APNs token. Use the FCM token for
Firebase `message.token`; `getAPNSToken()` returns a different, Apple-specific token.

`getInitialPushPayload()` is a non-consuming lookup for this process's cold-start
notification. That notification may also arrive through `onNotification`; coordinate
business actions if you use both APIs. Warm taps do not change the initial payload.

## Behavior to account for

- Foreground remote messages produce an event without an extra notification banner.
- Background notification display is handled by the OS/Firebase.
- Custom data remains flat; `wasTapped` is always a boolean set by the plugin.
- Startup buffers are bounded and process-local. They are not a persistent inbox.
- Silent delivery, background JavaScript, and delivery to a terminated or force-stopped
  app depend on platform behavior and are not guaranteed.
- `deleteInstanceId()` deletes the default Messaging token, not the shared Firebase
  Installation identity or backend records.

## Documentation

Start with the [documentation index](docs/README.md).

| Guide                                         | Covers                                                    |
| --------------------------------------------- | --------------------------------------------------------- |
| [Configuration](docs/CONFIGURATION.md)        | Firebase files, signing, preferences, native dependencies |
| [API reference](docs/API.md)                  | Every public method, events, channels, TypeScript         |
| [Delivery and payloads](docs/DELIVERY.md)     | Message format, taps, cold starts, buffering              |
| [Troubleshooting](docs/TROUBLESHOOTING.md)    | Missing APNs tokens, `UNREGISTERED`, build failures       |
| [Migration](MIGRATION.md)                     | Legacy plugin replacement and earlier checkout upgrades   |
| [Compatibility](COMPATIBILITY.md)             | Preserved API and deliberate behavior changes             |
| [Development](docs/DEVELOPMENT.md)            | Build, test, smoke, and local packaging commands          |
| [Architecture](docs/IMPLEMENTATION-REPORT.md) | Native integration and lifecycle implementation           |
| [Validation](docs/VALIDATION.md)              | Dated results and verification limits                     |
| [Device acceptance](docs/DEVICE-TESTS.md)     | Checks requiring real Firebase configuration and devices  |

The repository includes a framework-free [example application](example/). The
plugin is distributed under the [MIT license](LICENSE); see [NOTICE](NOTICE).
