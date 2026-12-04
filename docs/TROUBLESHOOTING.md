# Troubleshooting

[AI:X — EXECUTE](https://0rwx.com/) · [Documentation index](README.md)

Begin with the native error and the platform/build that produced it. A token saved
in a database, a successful simulator build, and notification permission are each
useful checks, but they establish different things.

## No APNs token before fetching an FCM token

Typical error:

```text
No APNS token specified before fetching FCM Token
```

Firebase does not yet have an APNs token for this iOS installation. Notification
permission completion does not wait for APNs registration.

1. Register `FCM.onTokenRefresh` before asynchronous initialization. Use its token
   when registration completes; do not assume immediate `getToken()` success.
2. Reinstall the updated plugin and run `cordova prepare ios`. Verify the app target's
   Push Notifications capability and the signing file's `aps-environment` entry.
3. Check the Apple App ID, signing team, profile, and final signed entitlements.
   Changing a plist alone cannot grant an entitlement missing from the profile.
4. Keep Firebase's AppDelegate proxy enabled. Review native logs for APNs registration
   failures, connectivity errors, and other plugins intercepting callbacks.
5. Rebuild and install the native application. Test APNs behavior with a correctly
   provisioned device; a simulator compilation is not a delivery test.

After registration, `getAPNSToken()` should return the APNs hex string, and
`getToken()` should return the distinct FCM registration token. Your Firebase backend
needs the latter. See [iOS configuration](CONFIGURATION.md#ios-signing-and-apns).

An APNs credential uploaded to Firebase is needed for delivery, but its presence
does not by itself prove that the local app completed APNs registration.

## Backend returns NotRegistered or UNREGISTERED

Inspect Firebase's original error JSON. HTTP 404 with the FCM detail
`UNREGISTERED` means the addressed registration is no longer valid. Reinstalls,
unregistration, token rotation, or invalidated APNs registration can cause this.
Stop targeting that registration and obtain the current installation's token.
[Firebase error reference](https://firebase.google.com/docs/cloud-messaging/error-codes).

Compare the current `FCM.getToken()` result with the exact token the server sends,
not just the last value displayed in a datastore. Check for stale client records,
a second token field taking precedence, and backend caches of invalid tokens. Save
refreshes promptly. The plugin does not manage your backend records or caches.

Related Firebase errors identify different checks:

| Error detail             | Check                                                              |
| ------------------------ | ------------------------------------------------------------------ |
| `SENDER_ID_MISMATCH`     | The sending Firebase project and the token's sender configuration. |
| `THIRD_PARTY_AUTH_ERROR` | APNs or web-push credentials configured at Firebase.               |
| `INVALID_ARGUMENT`       | Token format and the detailed payload field violations.            |

These distinctions come from the [Firebase error reference](https://firebase.google.com/docs/cloud-messaging/error-codes).

## Plugin skipped during installation

Cordova may print an engine mismatch and skip a platform without a failing exit
code. Read the installation output and check the installed plugin list.

```sh
cordova --version
cordova platform list
cordova plugin list
```

Run the CLI version check from the consuming app's directory. A project dependency,
a global installation, and a `bunx`/`npx` resolution can select different versions.
This release requires Cordova CLI 13.x, cordova-ios 8.x, and cordova-android 15.x.

## Firebase configuration fails prepare

Confirm that the selected file exists, matches the Cordova package/bundle ID, and
contains Firebase's actual app configuration. Review `FCM_IOS_CONFIG_FILE` and
`FCM_ANDROID_CONFIG_FILE` overrides, including saved installation variables.
Prepare the target platform again after correcting the source file. Do not copy
build-fixture configuration from smoke tests into an application.

## Missing events or duplicate application actions

- Register listeners synchronously after `deviceready`; drained events are not replayed.
- If you use both initial lookup and events, handle their shared cold-start message once
  at the application level.
- Check custom SceneDelegate overrides call `super` and other notification/messaging
  delegates forward callbacks. A delegate installed later can intercept delivery.
- Check Android notification authorization and the selected channel separately from
  token registration.

See [delivery](DELIVERY.md) and [native integration](IMPLEMENTATION-REPORT.md).

## iOS prepare requests CocoaPods after removal

Cordova iOS 8 can leave an empty `Podfile` when removing an SPM-only plugin. Save
native app customizations and recreate the generated iOS platform using the
[migration procedure](../MIGRATION.md). The plugin does not delete application
Podfiles or introduce Firebase CocoaPods dependencies.

## Native dependency conflicts

Remove obsolete Firebase, Instance ID, CocoaPods, and SDK-version overrides from
the consuming app. Check other Firebase plugins against the selected versions in
[configuration](CONFIGURATION.md#native-dependencies). Recreate generated platforms
if they retain old native files. Dependency conflicts should be resolved explicitly;
the plugin does not silently select a different Firebase SDK version.

## GitHub Actions cannot find sdkmanager

The Android workflow calls the runner's installed tool directly:

```sh
"$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" \
  'platforms;android-36' 'build-tools;36.0.0'
```

This avoids relying on the command-line tools directory being on `PATH`. GitHub's
[runner installation script](https://github.com/actions/runner-images/blob/main/images/ubuntu/scripts/build/install-android-sdk.sh)
defines that layout. Custom runners must provide the Android SDK and `ANDROID_HOME`.
