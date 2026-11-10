import FCM, {
  FCM as named,
  FCMPlugin,
  type IDisposable,
  type INotificationPayload,
  type IRequestPushPermissionOptions,
  type IChannelConfiguration,
} from '../types/FCMPlugin';
const instance: FCMPlugin = new FCMPlugin();
const options: IRequestPushPermissionOptions = { ios9Support: { timeout: 10 } };
const channel: IChannelConfiguration = {
  id: 'news',
  name: 'News',
  importance: 'high',
};
const subscription: IDisposable = FCM.onNotification(
  (payload: INotificationPayload) => {
    console.log(payload.wasTapped);
  },
);
void instance.requestPushPermission(options);
void named.createNotificationChannel(channel);
void window.FCM.getToken();
subscription.dispose();
