# Configuration

[AI:X — EXECUTE](https://0rwx.com/) · [Documentation index](README.md)

Run plugin and platform commands in the consuming Cordova application directory.
The plugin supports the following release baselines; later platform major versions
are excluded by its engine requirements until separately validated.

## Native dependencies

| Component                      | Selected version or requirement                               |
| ------------------------------ | ------------------------------------------------------------- |
| Cordova CLI                    | 13.x; tested with 13.0.0                                      |
| Node.js                        | 22.14+; CI selects Node 24                                    |
| cordova-ios                    | 8.x; tested with 8.2.0                                        |
| iOS / Apple tools              | iOS 15+, Xcode 26.2+, Swift compiler 6.2.3+                   |
| Swift language mode            | Swift 5                                                       |
| Firebase Apple                 | Exactly 13.1.1, through Swift Package Manager                 |
| cordova-android                | 15.x; tested with 15.1.0                                      |
| Android                        | Minimum API 24, compile/target API 36                         |
| Android Build Tools            | 36.0.0                                                        |
| JDK / Gradle                   | JDK 17; Cordova's Gradle 8.14.2 wrapper                       |
| Android Gradle Plugin / Kotlin | Cordova's AGP 8.10.1 and Kotlin 2.1.21                        |
| Firebase Android               | BoM 35.1.0, resolving Messaging 26.0.1 in the recorded builds |
| Google Services Gradle plugin  | 4.5.0, enabled through Cordova preferences                    |

FirebaseCore and FirebaseMessaging are used on iOS. Android uses Firebase
Messaging through the BoM. The plugin has no production npm dependencies and does
not require Firebase Analytics. Native dependency versions are release-controlled;
legacy SDK-version variables are not supported.

The selected SDKs retain the token API used by this plugin while deprecating it in
favor of FID registration. Keep the new FID registration mode disabled for an
existing `message.token` backend. See the [compatibility exception](../COMPATIBILITY.md#firebase-13--messaging-26-registration-transition).

## Firebase application files

Download the files from the Firebase applications matching your Cordova IDs:

- Android: `google-services.json`, matching the Android package name.
- iOS: `GoogleService-Info.plist`, matching the iOS bundle identifier.

The default source is the Cordova project root. Only the file for a platform being
prepared is required. The hook validates identifiers and required Firebase fields;
missing, malformed, or mismatched files fail with an actionable error. It does not
fetch or generate configuration for you. Keep native configuration out of `www`.

### Preferences

| Preference                          | Purpose                                                     | Default                                    |
| ----------------------------------- | ----------------------------------------------------------- | ------------------------------------------ |
| `FCM_ANDROID_CONFIG_FILE`           | Android Firebase file, relative to the app root or absolute | `google-services.json`                     |
| `FCM_IOS_CONFIG_FILE`               | iOS Firebase file, relative to the app root or absolute     | `GoogleService-Info.plist`                 |
| `FCM_APNS_ENVIRONMENT`              | Explicit iOS APNs entitlement environment                   | Preserve existing; otherwise `development` |
| `ANDROID_DEFAULT_NOTIFICATION_ICON` | Android notification icon resource                          | `@mipmap/ic_launcher`                      |

```xml
<platform name="android">
  <preference name="FCM_ANDROID_CONFIG_FILE" value="environments/staging/google-services.json" />
</platform>
<platform name="ios">
  <preference name="FCM_IOS_CONFIG_FILE" value="environments/staging/GoogleService-Info.plist" />
</platform>
<preference name="deployment-target" value="15.0" />
```

Firebase-file and APNs preferences may also be supplied as saved plugin installation
variables. Application preferences take precedence over installation variables.
For example, when installing a local checkout:

```sh
cordova plugin add /absolute/path/to/cordova-plugin-firebasemessaging \
  --variable ANDROID_DEFAULT_NOTIFICATION_ICON=@drawable/notification_icon
```

Provide that icon through the application's Android resources. Use a monochrome
small-notification icon suitable for Android's notification area.

## iOS signing and APNs

Since 1.0.1, installation and prepare enable `com.apple.Push` on the application
target and add missing `aps-environment` entries to the signing files selected by
its build configurations. The hook follows project-level inherited signing paths
and resolves standard build variables, including `TARGET_NAME`, `CONFIGURATION`,
`SRCROOT`, and `PROJECT_DIR`. An unresolved custom path fails instead of producing
a file with a literal variable in its name.

Unrelated entitlements, signing identities, profiles, other capabilities, and
extension targets are preserved. Missing signing files or references are created.
Existing APNs environment values and build-setting expressions are retained unless
an explicit `FCM_APNS_ENVIRONMENT` preference overrides them.

Missing environments start as `development`. The final signed environment must
match the provisioning profile; Xcode signing/export determines the distributed
app's entitlement. For a manually signed production build, configure the appropriate
profile and explicitly select the environment:

```xml
<platform name="ios">
  <preference name="FCM_APNS_ENVIRONMENT" value="production" />
</platform>
```

The preference accepts only `development` or `production` and is applied on every
prepare. It cannot grant capabilities absent from the provisioning profile.

You must also:

1. Enable push notifications for the Apple App ID.
2. Select a signing team and a provisioning profile with the appropriate APNs entitlement.
3. Upload an APNs authentication key or certificate in Firebase's Cloud Messaging settings.
4. Build and install the native application after preparing the plugin.

Keep `FirebaseAppDelegateProxyEnabled` enabled or absent. The legacy `false` setting
is rejected because Firebase's proxy maps the APNs token to Messaging. The plugin
registers with APNs automatically. Permission authorization and APNs registration
are separate operations; see [token readiness](TROUBLESHOOTING.md#no-apns-token-before-fetching-an-fcm-token).

The plugin adds the `remote-notification` background mode. This enables the app to
participate in supported remote-notification delivery; it does not guarantee silent
delivery or background JavaScript execution.

Apple documents the [APNs entitlement](https://developer.apple.com/documentation/bundleresources/entitlements/aps-environment)
and [APNs registration](https://developer.apple.com/documentation/usernotifications/registering-your-app-with-apns).

## Generated project integration

| Platform | Prepare behavior                                                                                                                                                                    |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android  | Copies the selected JSON to `platforms/android/app/google-services.json`; enables Kotlin and Google Services through Cordova preferences.                                           |
| iOS      | Copies the selected plist into `App/Resources`, adds it to the app's bundle resources, adapts the generated SceneDelegate, and configures push capability and signing entitlements. |

The hook does not replace Cordova's Gradle wrapper, AGP, or Kotlin version. On iOS,
the generated `SceneDelegate` inherits from `FCMSceneDelegate` so notification launch
information is captured before Cordova initializes the WebView. Custom overrides
must call `super`; an unsupported custom superclass fails with integration guidance.

Removal restores the generated SceneDelegate import and superclass. Firebase
resources, shared build preferences, push capability, and entitlements remain
because other application code or plugins may need them. Review retained settings
when removing Firebase entirely. See [architecture](IMPLEMENTATION-REPORT.md) for
notification delegate coexistence and custom AppDelegate forwarding.
