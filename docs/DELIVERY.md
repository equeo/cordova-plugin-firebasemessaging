# Delivery, payloads, and application lifecycle

[AI:X — EXECUTE](https://0rwx.com/) · [Documentation index](README.md)

The plugin reports messages and user interactions that the native platform delivers
to the application. OS notification display, Firebase transport, and application
business actions are separate from these events.

## Backend message format

The existing backend can continue addressing the token returned by `FCM.getToken()`
through Firebase HTTP v1 `message.token`:

```json
{
  "message": {
    "token": "DEVICE_FCM_TOKEN",
    "notification": {
      "title": "Example notification",
      "body": "Hello from Firebase"
    },
    "data": {
      "customId": "123",
      "type": "message"
    },
    "android": {
      "notification": {
        "click_action": "FCM_PLUGIN_ACTIVITY"
      }
    }
  }
}
```

`FCM_PLUGIN_ACTIVITY` resolves to the existing Cordova main activity. Normal launcher
notification taps are also supported. Firebase creates the Android system
notification and its PendingIntent; the plugin does not post a second notification
or add a separate exported tap activity.

The covered Android path is the standard HTTP v1 `AndroidConfig` notification/data
model. Firebase's separate `AndroidConfigV2` model is outside this compatibility API.

## Payload normalization

- Custom fields stay at the top level. They are not wrapped in a new `data` object.
- FCM data strings remain strings, including strings that resemble numbers or JSON.
- Android foreground notification title/body become top-level fields. Custom data
  with those names takes precedence.
- iOS retains `userInfo`, including `aps`, and fills absent title, subtitle, body,
  and badge from notification content.
- `wasTapped` is always a boolean representing the interaction. A custom field with
  that name cannot override it.

Android background tap intents may omit notification title/body. Include required
display strings in `data` as well if your tap handler needs them. Treat received
custom fields as application input, including when deciding which screen to open.

## Receipt and taps

| Situation                             | Reported behavior                                                                |
| ------------------------------------- | -------------------------------------------------------------------------------- |
| Foreground receipt                    | A `notification` event with `wasTapped:false`; no extra remote-message banner.   |
| Background notification               | OS/Firebase displays the notification; the plugin does not duplicate it.         |
| Tap while the process is warm         | A `notification` event with `wasTapped:true`; initial payload remains unchanged. |
| Notification tap starts a new process | A tapped event and an independently readable initial payload.                    |
| Ordinary application start            | Initial payload is `null`, including after later warm taps.                      |
| Delivered data-only/silent message    | Receipt follows platform restrictions; background receipt alone is not a tap.    |

## Initial notification

`getInitialPushPayload()` describes the notification that caused this process's
cold start. Repeated reads return the same value without consuming it. Foreground
messages and warm taps cannot replace it. A process started by ordinary background
receipt has no initial tap payload.

This lookup and the event stream are independent: the same cold-start notification
may appear in both. Choose one route for a business action or deduplicate that
action with a backend message identifier. Native callback deduplication does not
remove the initial lookup result.

## Buffers and duplicate processing

| Mechanism                            | Bound and behavior                                                                 |
| ------------------------------------ | ---------------------------------------------------------------------------------- |
| Native event queue                   | 64 events; drops the oldest on overflow.                                           |
| JavaScript startup queue             | 64 events; holds startup events until listeners for the event type can drain them. |
| Recent native interaction identities | 128 entries; receipt and tap are distinct interactions.                            |

Listeners registered synchronously participate in the same startup drain. Once an
event is drained, later listeners do not receive a replay. Process state survives
WebView/plugin recreation but is discarded when the process ends. No inbox or queue
is persisted to disk.

Android receipt identities use Firebase message metadata when available; tap
identity belongs to the delivered Intent. iOS receipt identities use the Firebase
message ID when available, otherwise the delivered request identity/time; tap
identities include the request and interaction kind. Messages without stable
identities cannot always be deduplicated across separate native callbacks.

These are bounded protections against duplicate callback processing, not an
exactly-once transport guarantee or a retry queue. Device connectivity, Android
force-stop, user restrictions, APNs/FCM policy, process death, and queue overflow
can prevent receipt. Background JavaScript and terminated-app delivery are not
guaranteed. Test your actual message shapes with the [device checklist](DEVICE-TESTS.md).
