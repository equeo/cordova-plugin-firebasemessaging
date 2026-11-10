# Device acceptance checklist

Use real Firebase configuration and a signed application with correct APNs
provisioning. Repeat on iOS 15 and current iOS, Android API 24/26/32/33/current,
including a physical iPhone and Google Play-enabled Android device. Mock/unit tests
and simulator compilation cannot establish successful APNs/FCM delivery.

Record app/platform/OS/SDK versions, message IDs, payloads, and observed event counts.

- [ ] Fresh normal start returns null repeatedly from initial lookup.
- [ ] Permission undetermined: false; request accept: true; deny: false.
- [ ] Android 13+ prompt, denied/repeated prompt, app-wide Settings disabled,
      and permission dialog cancelled/Activity destroyed.
- [ ] iOS authorized/provisional/denied states, missing signing entitlement,
      APNs registration failure, and no duplicate permission completion.
- [ ] Retrieve nonempty FCM token; retrieve real APNs hex on iOS, empty on Android.
- [ ] Observe token refresh and update backend; unavailable-token/network errors
      reject, and a timeout produces one rejection even if SDK later completes.
- [ ] Subscribe/unsubscribe news and observe backend delivery behavior.
- [ ] Verify implicit ios/android/all compatibility topics at first registration.
- [ ] Foreground notification+data: flat fields, one false-tapped event, no banner.
- [ ] Background notification+data: one system notification, then one true-tapped
      event; initial remains null on a warm process.
- [ ] Terminate process (not Android force-stop), send notification, tap: same true-
      tapped initial payload on every lookup, and independently one event.
- [ ] Test both FCM_PLUGIN_ACTIVITY and standard launcher notification taps.
- [ ] Normal process start after old notification handling inherits no initial state.
- [ ] Receive several distinct notifications, then tap each; no accidental
      message-content deduplication. Receive and tap must be distinct interactions.
- [ ] Receive before deviceready/listener startup and verify ordered bounded drain;
      recreate WebView/Activity and repeat. No duplicate bridge or repeated drain.
- [ ] Queue overflow (>64) drops oldest events without growing memory indefinitely.
- [ ] Existing Activity rotation/recreation does not turn a warm tap into cold start.
- [ ] Create channel with all options/custom raw sound; verify immutability and
      user overrides; test invalid sound/options and API 24–25 behavior.
- [ ] Clear delivered notifications without scheduling local notifications.
- [ ] Delete token, observe subsequent regeneration, explicitly update backend;
      do not assume topic/server/global revocation.
- [ ] Verify iOS existing notification delegate still receives local notifications
      and responses; test any other installed notification plugin's forwarding.
- [ ] Data-only/silent pushes in foreground/background/terminated states: record
      platform limits, never count receipt as a tap or promise background JS.
- [ ] Force-stop/offline/restricted-device behavior is documented without claiming
      guaranteed delivery or durable storage.

Release gate: complete this checklist for the application's supported device set
before calling the plugin's real-world delivery behavior verified.
