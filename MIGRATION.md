# Migration to version 1.0.1

[AI:X — EXECUTE](https://0rwx.com/) · [Documentation index](docs/README.md)

Version 1.0.1 is prepared for local installation and has not been published to npm.
Use the checkout or extract a local tarball and install its `package` directory.
The JavaScript global remains `FCM`, and the native service remains `FCMPlugin`.

## Identify the installed plugin

Run `cordova plugin list` in the consuming app and remove the ID actually installed:

| Earlier installation                 | ID                                               |
| ------------------------------------ | ------------------------------------------------ |
| Audited legacy plugin                | `cordova-plugin-fcm-with-dependecy-updated`      |
| Earlier checkout of this replacement | `cordova-plugin-equeo-firebasemessaging`         |
| Current scoped identity              | `@equeo-legacy/cordova-plugin-firebasemessaging` |

The legacy ID's spelling is intentional. Remove old native implementations before
installing this replacement; do not keep two plugins owning the same FCM integration.
The scoped npm name, Cordova ID, and Swift package/product identity now match.

## Upgrade an earlier checkout

Save application-owned native customizations before recreating a generated platform.
Keep your real Firebase configuration files at the Cordova app root, and preserve
any installation variables you need to supply again.

For an app with the earlier unscoped replacement ID and an existing iOS platform:

```sh
cordova plugin rm cordova-plugin-equeo-firebasemessaging
cordova platform rm ios
cordova plugin add /absolute/path/to/cordova-plugin-firebasemessaging
cordova platform add ios@8.2.0
cordova prepare
```

If the installed plugin already has the scoped ID, use
`cordova plugin rm @equeo-legacy/cordova-plugin-firebasemessaging` as the first command.
For Android-only applications, omit the two iOS platform commands. Recreate Android
as well if upgrading an unsupported platform version or removing stale native code.

Cordova iOS 8 can leave an empty `Podfile` when removing an SPM-only plugin. Recreating
the generated iOS platform avoids a subsequent prepare requesting CocoaPods. The
plugin does not delete application Podfiles or add Firebase CocoaPods dependencies.

After installing 1.0.1, prepare configures the app's Push Notifications capability
and fills missing APNs entitlements. Existing APNs environments are retained unless
`FCM_APNS_ENVIRONMENT` explicitly overrides them. Rebuild the native app; see
[signing configuration](docs/CONFIGURATION.md#ios-signing-and-apns).

## Replace the legacy implementation

1. Save native app customizations and remove the legacy plugin ID shown by
   `cordova plugin list`.
2. Upgrade the CLI to Cordova 13.x. Use cordova-ios 8.x / iOS 15+ and
   cordova-android 15.x / API 24+. Check the full [tool requirements](docs/CONFIGURATION.md#native-dependencies).
3. Recreate unsupported or stale generated platforms after preserving customizations.
   For iOS removal/reinstallation, follow the procedure above.
4. Remove legacy AppDelegate categories, Firebase CocoaPods integration, and
   `FirebaseAppDelegateProxyEnabled=false`. Keep an APNs-enabled App ID and matching
   provisioning profile. Configure Firebase's APNs credentials separately.
5. Put the correct Firebase app files beside `config.xml`, or configure
   `FCM_ANDROID_CONFIG_FILE` / `FCM_IOS_CONFIG_FILE` preferences.
6. Remove obsolete version variables: `ANDROID_FCM_VERSION`, `ANDROID_IID_VERSION`,
   `ANDROID_FIREBASE_BOM_VERSION`, `ANDROID_GOOGLE_SERVICES_VERSION`,
   `ANDROID_GRADLE_TOOLS_VERSION`, and `IOS_FIREBASE_MESSAGING_VERSION`.
   `ANDROID_DEFAULT_NOTIFICATION_ICON` remains supported.
7. Install the local plugin, add the supported platforms that are not already
   present, then run `cordova prepare` and rebuild.

Cordova-global calls need no package import changes. Update TypeScript imports to
`@equeo-legacy/cordova-plugin-firebasemessaging` if your app uses module imports.
No Ionic, Angular, or RxJS wrapper is shipped.

## Behavior to review

| Area                       | Current behavior                                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Permissions                | Returns actual authorization and requests Android 13+ notification permission. Undetermined iOS authorization is false.               |
| Token deletion             | Deletes only the default Messaging token; preserves the shared Installation identity. Server records need application management.     |
| Topic commands             | Await SDK completion and resolve `void`; errors/timeouts reject.                                                                      |
| Initial notification       | Non-consuming lookup for this process's notification-caused cold start. Warm taps and ordinary background receipt cannot populate it. |
| Initial lookup plus events | Both may expose the same cold-start message. Coordinate business actions in your app.                                                 |
| Payload                    | Custom data stays flat; `wasTapped` is always boolean.                                                                                |
| Android tap title/body     | Availability depends on Firebase's intent extras. Include required strings in `data`.                                                 |
| iOS notification clearing  | Removes delivered notifications without an extra badge reset.                                                                         |
| Buffering                  | Bounded, process-local startup buffering; no durable inbox or background JS guarantee.                                                |

The old implicit `ios`/`all` and `android`/`all` topic requests remain. The existing
`FCM_PLUGIN_ACTIVITY` click action is supported on Android's main activity.

Keep Firebase's FID registration mode disabled for an existing `message.token`
backend. The selected SDKs' token APIs are deprecated but retained for compatibility;
see the [audit](COMPATIBILITY.md#firebase-13--messaging-26-registration-transition).
Review [delegate coexistence](docs/IMPLEMENTATION-REPORT.md#ios-runtime) if combining
notification plugins, then complete [device acceptance](docs/DEVICE-TESTS.md).
