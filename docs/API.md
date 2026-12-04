# JavaScript API

[AI:X — EXECUTE](https://0rwx.com/) · [Documentation index](README.md)

The Cordova global is `FCM`; its native service name is `FCMPlugin`. Use it after
`deviceready`. Native commands return Promises. SDK failures and invalid arguments
reject. `getToken()`, `deleteInstanceId()`, and topic operations have a 60-second
native timeout. A timed-out SDK operation may still finish later, but its command
callback completes once. `getAPNSToken()` reads the currently available APNs token
without waiting for registration.

## Tokens and permissions

| Method                            | Return value       | Behavior                                                                                                                                    |
| --------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `getToken()`                      | `Promise<string>`  | Current default Firebase Messaging registration token. May reject while iOS APNs registration is pending.                                   |
| `getAPNSToken()`                  | `Promise<string>`  | Actual lowercase hexadecimal APNs token on iOS; rejects if unavailable. Returns `""` on Android.                                            |
| `hasPermission()`                 | `Promise<boolean>` | Current notification authorization. Undetermined is false; iOS authorized, provisional, and ephemeral states are true.                      |
| `requestPushPermission(options?)` | `Promise<boolean>` | Requests iOS alert/sound/badge authorization or Android 13+ notification permission. Earlier Android versions report current authorization. |
| `deleteInstanceId()`              | `Promise<void>`    | Deletes the default Messaging registration token. Does not delete the shared Firebase Installation identity or backend records.             |

The legacy permission options remain accepted and serialized for compatibility:

```ts
interface IRequestPushPermissionOptions {
  ios9Support?: { timeout?: number; interval?: number };
}
```

Their default values are 10 and 0.3. Modern native permission handling does not use
these obsolete polling options.

Persist FCM tokens on your backend and replace them after refresh. A valid token
is not proof that notification presentation is authorized. Deleting a token does
not globally revoke subscriptions or clean up server data; auto-initialization or
a later `getToken()` can generate another token.

## Notifications and topics

| Method                              | Return value                            | Behavior                                                                                               |
| ----------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `getInitialPushPayload()`           | `Promise<INotificationPayload \| null>` | Non-consuming lookup for this process's notification-caused cold start. Warm taps do not populate it.  |
| `clearAllNotifications()`           | `Promise<void>`                         | Removes delivered notifications from the app's notification center/tray. Does not reset the iOS badge. |
| `subscribeToTopic(topic)`           | `Promise<void>`                         | Resolves after the Firebase SDK operation succeeds.                                                    |
| `unsubscribeFromTopic(topic)`       | `Promise<void>`                         | Resolves after the Firebase SDK operation succeeds.                                                    |
| `createNotificationChannel(config)` | `Promise<void>`                         | Creates an Android channel; resolves without work on iOS.                                              |

Topic names must contain 1–900 characters from `a-z A-Z 0-9 - _ . ~ %`; omit the
`/topics/` prefix. Compatibility topics `ios`/`all` or `android`/`all` are requested
at native runtime startup. Automatic subscription failures are logged separately.

```js
await FCM.subscribeToTopic('news');
await FCM.unsubscribeFromTopic('news');
```

The plugin does not schedule local notifications or expose badge-setting, action-button,
or persistent-inbox APIs. See [delivery](DELIVERY.md) for payload and lifecycle rules.

## Events and listener disposal

| Helper                               | Callback value                                            |
| ------------------------------------ | --------------------------------------------------------- |
| `onNotification(callback, options?)` | Flat notification payload, including boolean `wasTapped`. |
| `onTokenRefresh(callback, options?)` | Nonempty FCM token string.                                |

Each helper returns an independent `{ dispose(): void }` subscription. Pass
`{ once: true }` to remove that listener after one event.

```js
const subscription = FCM.onNotification((payload) => {
  console.log(payload.wasTapped, payload.customId);
});

FCM.onTokenRefresh((token) => console.log('New token', token), { once: true });

// When this part of your application no longer needs notifications:
subscription.dispose();
```

Direct listeners use the shared `eventTarget` and read `CustomEvent.detail`:

```js
function handleNotification(event) {
  console.log(event.detail);
}

FCM.eventTarget.addEventListener('notification', handleNotification);
FCM.eventTarget.removeEventListener('notification', handleNotification);
```

Event names are `notification` and `tokenRefresh`. Both helper and direct listeners
participate in startup buffering. Already drained events are not replayed for later
listeners. Register listeners synchronously when `deviceready` fires.

## Payload type

```ts
interface INotificationPayload {
  wasTapped: boolean;
  [key: string]: any;
}
```

Custom fields remain flat and FCM data strings remain strings. The plugin sets
`wasTapped` from the actual interaction, overriding a custom value with that name.
The [delivery guide](DELIVERY.md) describes platform normalization and cold starts.

## Android notification channels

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

| Field                 | Values / default                                                |
| --------------------- | --------------------------------------------------------------- |
| `id`, `name`          | Required nonempty strings.                                      |
| `description`         | Optional string.                                                |
| `importance`          | `none`, `min`, `low`, `default`, `high`; defaults to `default`. |
| `visibility`          | `public`, `private`, `secret`; defaults to `private`.           |
| `lights`, `vibration` | Optional booleans.                                              |
| `sound`               | Optional Android raw-resource name, without extension.          |

A custom sound name must use lowercase letters, digits, or underscores and refer
to an installed `res/raw` resource. On Android API 26+, a missing sound resource
rejects. On API 24–25, the command validates the basic options and returns without
creating a channel. Android controls existing channel behavior and user overrides;
recreating a channel does not reset immutable importance or sound settings.

Use the channel ID in the backend message's `android.notification.channel_id`.

## TypeScript and CommonJS

The package includes generated declarations. A Cordova application using the global
can add this to its TypeScript declarations:

```ts
/// <reference types="@equeo-legacy/cordova-plugin-firebasemessaging" />
```

Module consumers can use the supplied exports:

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

The CommonJS entry returns the singleton and exposes matching named/default `FCM`
and `FCMPlugin` exports. Constructing another `FCMPlugin` instance shares the same
native event bridge. Runtime imports require a Cordova browser environment; this
is not a standalone Node.js messaging client. Applications using ordinary script
tags can use the global without adding a bundler.
