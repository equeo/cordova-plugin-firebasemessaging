function log(label, value) {
  document.getElementById('output').textContent +=
    `${label}: ${JSON.stringify(value)}\n`;
}
document.addEventListener('deviceready', () => {
  FCM.onNotification((payload) => log('notification', payload));
  FCM.onTokenRefresh((token) => log('tokenRefresh', token));
  const actions = {
    permission: () => FCM.requestPushPermission(),
    status: () => FCM.hasPermission(),
    token: () => FCM.getToken(),
    initial: () => FCM.getInitialPushPayload(),
    subscribe: () => FCM.subscribeToTopic('news'),
    unsubscribe: () => FCM.unsubscribeFromTopic('news'),
    channel: () =>
      FCM.createNotificationChannel({
        id: 'news',
        name: 'News',
        importance: 'high',
      }),
    clear: () => FCM.clearAllNotifications(),
  };
  Object.entries(actions).forEach(([id, action]) => {
    document.getElementById(id).addEventListener('click', () => {
      action()
        .then((value) => log(id, value))
        .catch((error) => log(`${id} failed`, String(error)));
    });
  });
  FCM.getInitialPushPayload()
    .then((value) => log('initial', value))
    .catch((error) => log('initial failed', String(error)));
});
