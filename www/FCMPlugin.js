'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
exports.FCM = exports.FCMPlugin = void 0;
function cordova() {
  return window.cordova;
}
const limit = 64;
class BridgeEventTarget extends EventTarget {
  constructor() {
    super(...arguments);
    this.entries = [];
  }
  hasListeners(type) {
    return this.entries.some((entry) => entry.type === type);
  }
  addEventListener(type, callback, options) {
    var _a, _b, _c;
    if ((type !== 'notification' && type !== 'tokenRefresh') || !callback) {
      super.addEventListener(type, callback, options);
      return;
    }
    const config =
      typeof options === 'boolean'
        ? { capture: options }
        : options !== null && options !== void 0
          ? options
          : {};
    const capture =
      (_a = config.capture) !== null && _a !== void 0 ? _a : false;
    if (
      ((_b = config.signal) === null || _b === void 0 ? void 0 : _b.aborted) ||
      this.entries.some(
        (entry) =>
          entry.type === type &&
          entry.callback === callback &&
          entry.capture === capture,
      )
    )
      return;
    const handler = (event) => {
      if (config.once) this.removeEventListener(type, callback, capture);
      if (typeof callback === 'function') callback.call(this, event);
      else callback.handleEvent(event);
    };
    const abort = () => this.removeEventListener(type, callback, capture);
    const entry = {
      type,
      callback,
      handler,
      capture,
      removeAbort: () => {
        var _a;
        return (_a = config.signal) === null || _a === void 0
          ? void 0
          : _a.removeEventListener('abort', abort);
      },
    };
    this.entries.push(entry);
    super.addEventListener(type, handler, options);
    (_c = config.signal) === null || _c === void 0
      ? void 0
      : _c.addEventListener('abort', abort, { once: true });
    // Include direct eventTarget listeners in buffering and duplicate prevention.
    void Promise.resolve().then(() => drain(type));
  }
  removeEventListener(type, callback, options) {
    var _a;
    const capture =
      typeof options === 'boolean'
        ? options
        : (_a =
              options === null || options === void 0
                ? void 0
                : options.capture) !== null && _a !== void 0
          ? _a
          : false;
    const index = this.entries.findIndex(
      (entry) =>
        entry.type === type &&
        entry.callback === callback &&
        entry.capture === capture,
    );
    if (index < 0) {
      super.removeEventListener(type, callback, options);
      return;
    }
    const [entry] = this.entries.splice(index, 1);
    entry.removeAbort();
    super.removeEventListener(type, entry.handler, options);
  }
}
const target = new BridgeEventTarget();
const waiting = [];
const seen = new Set();
let initialization;
function exec(action, args = []) {
  return new Promise((resolve, reject) => {
    cordova().exec(resolve, reject, 'FCMPlugin', action, args);
  });
}
function payload(value) {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    typeof value.wasTapped === 'boolean'
  );
}
function receive(raw) {
  try {
    const event = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(event) || (event.length !== 2 && event.length !== 3))
      throw new Error('Expected [eventName, detail, interactionId?]');
    const [name, detail, id] = event;
    if (
      (name !== 'notification' && name !== 'tokenRefresh') ||
      (name === 'notification'
        ? !payload(detail)
        : typeof detail !== 'string') ||
      (id !== undefined && typeof id !== 'string')
    )
      throw new Error('Invalid native event');
    if (typeof id === 'string') {
      if (seen.has(id)) return;
      seen.add(id);
      if (seen.size > 128) seen.delete(seen.values().next().value);
    }
    const entry = event;
    if (!target.hasListeners(name)) {
      if (waiting.length === limit) waiting.shift();
      waiting.push(entry);
      return;
    }
    drain(name);
    target.dispatchEvent(new CustomEvent(name, { detail }));
  } catch (error) {
    console.error('FCM: invalid native event', error);
  }
}
function initialize() {
  if (!initialization) {
    initialization = exec('ready').then(() => {
      cordova().exec(
        receive,
        (error) => {
          console.error('FCM: native event bridge failed', error);
        },
        'FCMPlugin',
        'startJsEventBridge',
        [],
      );
    });
    // Constructor cannot return a Promise. Commands still receive this rejection.
    void initialization.catch((error) =>
      console.error('FCM: initialization failed', error),
    );
  }
  return initialization;
}
function drain(name) {
  if (!target.hasListeners(name)) return;
  const buffered = waiting.filter(([event]) => event === name);
  for (let index = waiting.length - 1; index >= 0; index--)
    if (waiting[index][0] === name) waiting.splice(index, 1);
  for (const [, detail] of buffered)
    target.dispatchEvent(new CustomEvent(name, { detail }));
}
function listen(name, callback, options = {}) {
  var _a;
  const handler = (event) => callback(event.detail);
  target.addEventListener(name, handler, {
    passive: true,
    once: (_a = options.once) !== null && _a !== void 0 ? _a : false,
  });
  return { dispose: () => target.removeEventListener(name, handler) };
}
class FCMPlugin {
  constructor() {
    this.eventTarget = target;
    void initialize();
  }
  async call(action, args = []) {
    await initialize();
    return exec(action, args);
  }
  async nothing(action, args = []) {
    await this.call(action, args);
  }
  async boolean(action, args = []) {
    const result = await this.call(action, args);
    if (typeof result === 'boolean') return result;
    if (result === 0 || result === 1) return result === 1;
    throw new Error(`FCM ${action}: expected a boolean native response`);
  }
  async token(action) {
    const result = await this.call(action);
    if (typeof result !== 'string' || !result)
      throw new Error(
        `FCM ${action}: token unavailable; check registration and Firebase configuration`,
      );
    return result;
  }
  clearAllNotifications() {
    return this.nothing('clearAllNotifications');
  }
  createNotificationChannel(config) {
    return cordova().platformId === 'android'
      ? this.nothing('createNotificationChannel', [config])
      : Promise.resolve();
  }
  deleteInstanceId() {
    return this.nothing('deleteInstanceId');
  }
  getAPNSToken() {
    return cordova().platformId === 'ios'
      ? this.token('getAPNSToken')
      : Promise.resolve('');
  }
  async getInitialPushPayload() {
    const result = await this.call('getInitialPushPayload');
    if (result === null || payload(result)) return result;
    throw new Error('FCM getInitialPushPayload: expected a payload or null');
  }
  getToken() {
    return this.token('getToken');
  }
  hasPermission() {
    return this.boolean('hasPermission');
  }
  requestPushPermission(options) {
    var _a, _b, _c, _d;
    return this.boolean('requestPushPermission', [
      (_b =
        (_a =
          options === null || options === void 0
            ? void 0
            : options.ios9Support) === null || _a === void 0
          ? void 0
          : _a.timeout) !== null && _b !== void 0
        ? _b
        : 10,
      (_d =
        (_c =
          options === null || options === void 0
            ? void 0
            : options.ios9Support) === null || _c === void 0
          ? void 0
          : _c.interval) !== null && _d !== void 0
        ? _d
        : 0.3,
    ]);
  }
  subscribeToTopic(topic) {
    return this.nothing('subscribeToTopic', [topic]);
  }
  unsubscribeFromTopic(topic) {
    return this.nothing('unsubscribeFromTopic', [topic]);
  }
  onNotification(callback, options) {
    return listen('notification', callback, options);
  }
  onTokenRefresh(callback, options) {
    return listen('tokenRefresh', callback, options);
  }
}
exports.FCMPlugin = FCMPlugin;
exports.FCM = new FCMPlugin();
exports.default = exports.FCM;

module.exports = Object.assign(exports.FCM, {
  FCM: exports.FCM,
  FCMPlugin: exports.FCMPlugin,
  default: exports.FCM,
});
