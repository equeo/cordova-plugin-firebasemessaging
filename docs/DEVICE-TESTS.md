# Device acceptance checklist

[AI:X — EXECUTE](https://0rwx.com/) · [Documentation index](README.md)

Use a disposable test application with real Firebase configuration, a correctly
signed iOS build, and a backend that sends the message shapes your application
uses. These checks are not marked complete by unit tests or simulator compilation.

## Record the environment

| Field       | Record for each run                                                          |
| ----------- | ---------------------------------------------------------------------------- |
| Application | Version/build, bundle/package ID, plugin version/commit.                     |
| Platform    | Cordova CLI/platform version, OS version, device model.                      |
| Native SDKs | Resolved Firebase and native build-tool versions.                            |
| iOS signing | Profile type and effective APNs environment; omit private keys.              |
| Messages    | Message ID, test payload, send time, receipt/tap time, observed event count. |

Include a physical iPhone and a Google Play-enabled Android device. Cover the
application's supported OS set, including the minimum iOS version and Android API
24/26/32/33 boundaries where relevant. Check the [validation record](VALIDATION.md)
for the automated work already completed.

## Installation and permissions

- [ ] Prepare twice and confirm stable native integration and configuration.
- [ ] Verify iOS Push Notifications capability and the final signed APNs entitlement.
- [ ] Confirm ordinary first launch repeatedly returns `null` from initial lookup.
- [ ] Test permission undetermined, accepted, denied, and changed in system settings.
- [ ] Test iOS provisional authorization where the app uses it.
- [ ] Test Android 13+ permission requests, cancellation, repeat requests, app-wide
      notification settings, and Activity destruction during a prompt.
- [ ] Observe actionable errors for missing entitlement or APNs registration failure.

## Registration and topics

- [ ] Receive a nonempty FCM token and persist it to the backend.
- [ ] Confirm the actual APNs hex token on iOS and empty APNs result on Android.
- [ ] Exercise iOS token requests before and after APNs registration completes.
- [ ] Observe token refresh and replace stale backend records.
- [ ] Confirm failed/unavailable token operations reject, including one rejection on
      timeout even if the SDK later completes.
- [ ] Subscribe/unsubscribe a test topic and verify the backend's delivery behavior.
- [ ] Verify implicit `ios`/`all` or `android`/`all` topic requests as required by the app.
- [ ] Delete the Messaging token, observe regeneration, and update backend state without
      assuming global subscription/server revocation.

## Receipt, taps, and lifecycle

- [ ] Foreground notification + data: flat payload, one `wasTapped:false` event, no extra banner.
- [ ] Background notification + data: one system notification, then a tapped event.
- [ ] Warm tap: `wasTapped:true`, with the prior initial-payload value unchanged.
- [ ] Cold notification tap: repeated initial lookups return the same tapped payload;
      the event stream independently exposes the interaction.
- [ ] If the app uses both APIs, confirm its business action runs once.
- [ ] Test `FCM_PLUGIN_ACTIVITY` and normal launcher notification taps on Android.
- [ ] Verify Android tap title/body handling with your actual backend payload.
- [ ] Restart normally after an earlier notification; no previous initial state survives.
- [ ] Receive distinct messages, then tap each; identical content must not merge
      different messages, and receipt/tap must remain separate interactions.
- [ ] Receive before listeners attach; verify startup drain and no duplicate bridge.
- [ ] Recreate the WebView/Activity and rotate the Android Activity without creating
      a false cold-start notification.
- [ ] Exercise more than 64 queued events and verify bounded oldest-event dropping.

## Presentation and coexistence

- [ ] Create channels with required/options/custom raw sound, and test invalid options.
- [ ] Verify API 24–25 channel no-op behavior and API 26+ channel creation.
- [ ] Confirm Android immutable channel settings and user overrides are respected.
- [ ] Clear delivered notifications and verify the expected badge behavior separately.
- [ ] On iOS, verify prior delegates still receive local notifications and responses.
- [ ] With other notification plugins installed, verify delegate forwarding and that
      custom SceneDelegate overrides call `super`.

## Restricted delivery

- [ ] Exercise data-only/silent messages in foreground, background, and terminated states.
- [ ] Record force-stop, offline, and restricted-device behavior without assuming delivery.
- [ ] Confirm background receipt is never classified as a tap solely because it arrived
      outside the foreground.
- [ ] Confirm the app tolerates process death and missing events; queues are not durable.

Keep results with the application's release evidence. Only describe a delivery
scenario as verified after recording it on the supported device/configuration set.
