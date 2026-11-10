# Migration from the legacy FCM plugin

1. Check `cordova plugin list` and remove the installed legacy ID. The audited
   repository used `cordova-plugin-fcm-with-dependecy-updated`:

   ```sh
   cordova plugin rm cordova-plugin-fcm-with-dependecy-updated
   ```

2. Upgrade to Cordova CLI 13, cordova-ios 8.x / iOS 15+, and cordova-android
   15.x / API 24+. Install Xcode 26.2+ with Swift 6.2.3+, JDK 17, Android SDK 36,
   and Build Tools 36.0.0. See README for exact selected versions.
3. Put Firebase application configuration files at the Cordova root. Replace old
   www/platform-local config copies with root files or the documented
   `FCM_ANDROID_CONFIG_FILE` / `FCM_IOS_CONFIG_FILE` preferences.
4. Remove `FirebaseAppDelegateProxyEnabled=false` from application configuration.
   Remove legacy AppDelegate categories and Firebase CocoaPods integration. Enable
   Push Notifications in signing/provisioning; the plugin does not set a fixed
   aps-environment value.
5. Remove obsolete SDK/tool version variables: `ANDROID_FCM_VERSION`,
   `ANDROID_IID_VERSION`, `ANDROID_FIREBASE_BOM_VERSION`,
   `ANDROID_GOOGLE_SERVICES_VERSION`, `ANDROID_GRADLE_TOOLS_VERSION`,
   `IOS_FIREBASE_MESSAGING_VERSION`. Keep `ANDROID_DEFAULT_NOTIFICATION_ICON` if used.
6. Install the replacement and prepare:

   ```sh
   cordova plugin add @equeo-legacy/cordova-plugin-firebasemessaging
   cordova prepare
   ```

7. If generated projects retain legacy files/build settings, recreate them (save
   application-owned native customizations first):

   ```sh
   cordova platform rm android ios
   cordova platform add android@15.1.0 ios@8.2.0
   cordova prepare
   ```

Supported `FCM` method calls, event names, CustomEvent.detail, disposal/once, and
flat custom payload handling remain the same. Update TypeScript package imports to
the new npm package identity if used; Cordova-global calls need no code changes.
No Ionic, Angular, or RxJS wrappers are shipped.

Firebase Apple 13 / Android Messaging 26 still support token registration but mark
those methods deprecated in favor of FID registration. Keep the new FID mode disabled
for existing message.token backends. This is documented explicitly in COMPATIBILITY.md;
changing backend addressing is outside this API-compatible migration.

Deliberate corrections:

- `requestPushPermission()` requests Android 13+ permission and returns real
  authorization; it no longer always returns true. Undetermined iOS permission
  consistently returns false from `hasPermission()`.
- `deleteInstanceId()` deletes only the default **Messaging registration token**.
  Shared Installation identity is preserved. Auto-initialization/getToken can
  regenerate it; backend records and topic removal need explicit management.
- Topic operations await SDK completion and resolve void as declared; incidental
  legacy iOS topic-string results are no longer returned. Errors/timeouts reject.
- Initial lookup is non-consuming and limited to a notification-caused cold start of this
  process. Warm taps/background receipt no longer become an initial payload.
  Initial lookup and notification events remain independent: the same cold-start
  payload may be received from both.
- Reserved `wasTapped` is always boolean, even if custom data supplies that key.
  iOS clears delivered notifications without legacy badge-reset side effects.
- Background Android tap title/body availability depends on Firebase's intent
  extras. Send required display strings in data as well. The legacy
  `FCM_PLUGIN_ACTIVITY` click action is supported on the existing main activity.
- Native/JS startup buffers improve early delivery, with documented bounded
  memory limits; they do not provide a durable inbox or guaranteed background JS.

Review README's delegate coexistence and SceneDelegate integration notes before
combining with another notification plugin. The removal hook restores the generated iOS superclass/import when this replacement
is later uninstalled. Shared build preferences/resources remain available to other
plugins.
Run the device checklist with your actual signing, APNs key, Firebase files, and
backend messages before shipping.
