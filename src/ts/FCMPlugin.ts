export interface IDisposable {
  dispose(): void;
}
export interface INotificationPayload {
  wasTapped: boolean;
  // The legacy contract permits arbitrary custom FCM data.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}
export interface IChannelConfiguration {
  id: string;
  name: string;
  description?: string;
  importance?: 'none' | 'min' | 'low' | 'default' | 'high';
  visibility?: 'public' | 'private' | 'secret';
  sound?: string;
  lights?: boolean;
  vibration?: boolean;
}
export interface IRequestPushPermissionOptions {
  /** Accepted for compatibility; modern platforms do not poll permission. */
  ios9Support?: { timeout?: number; interval?: number };
}
interface CordovaBridge {
  platformId: string;
  exec(
    success: (value: unknown) => void,
    failure: (error: unknown) => void,
    service: string,
    action: string,
    args: unknown[],
  ): void;
}
declare global {
  interface Window {
    FCM: FCMPlugin;
  }
  var FCM: FCMPlugin;
}
function cordova(): CordovaBridge {
  return (window as unknown as { cordova: CordovaBridge }).cordova;
}
type EventName = 'notification' | 'tokenRefresh';
type NativeEvent = [EventName, unknown, string?];
const limit = 64;
interface ListenerEntry {
  type: EventName;
  callback: EventListenerOrEventListenerObject;
  handler: EventListener;
  capture: boolean;
  removeAbort: () => void;
}
class BridgeEventTarget extends EventTarget {
  private readonly entries: ListenerEntry[] = [];
  hasListeners(type: EventName): boolean {
    return this.entries.some((entry) => entry.type === type);
  }
  override addEventListener(
    type: string,
    callback: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void {
    if ((type !== 'notification' && type !== 'tokenRefresh') || !callback) {
      super.addEventListener(type, callback, options);
      return;
    }
    const config =
      typeof options === 'boolean' ? { capture: options } : (options ?? {});
    const capture = config.capture ?? false;
    if (
      config.signal?.aborted ||
      this.entries.some(
        (entry) =>
          entry.type === type &&
          entry.callback === callback &&
          entry.capture === capture,
      )
    )
      return;
    const handler: EventListener = (event) => {
      if (config.once) this.removeEventListener(type, callback, capture);
      if (typeof callback === 'function') callback.call(this, event);
      else callback.handleEvent(event);
    };
    const abort = () => this.removeEventListener(type, callback, capture);
    const entry: ListenerEntry = {
      type,
      callback,
      handler,
      capture,
      removeAbort: () => config.signal?.removeEventListener('abort', abort),
    };
    this.entries.push(entry);
    super.addEventListener(type, handler, options);
    config.signal?.addEventListener('abort', abort, { once: true });
    // Include direct eventTarget listeners in buffering and duplicate prevention.
    void Promise.resolve().then(() => drain(type));
  }
  override removeEventListener(
    type: string,
    callback: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ): void {
    const capture =
      typeof options === 'boolean' ? options : (options?.capture ?? false);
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
    entry!.removeAbort();
    super.removeEventListener(type, entry!.handler, options);
  }
}
const target = new BridgeEventTarget();
const waiting: NativeEvent[] = [];
const seen = new Set<string>();
let initialization: Promise<void> | undefined;

function exec(action: string, args: unknown[] = []): Promise<unknown> {
  return new Promise((resolve, reject) => {
    cordova().exec(resolve, reject, 'FCMPlugin', action, args);
  });
}
function payload(value: unknown): value is INotificationPayload {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as INotificationPayload).wasTapped === 'boolean'
  );
}
function receive(raw: unknown): void {
  try {
    const event: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(event) || (event.length !== 2 && event.length !== 3))
      throw new Error('Expected [eventName, detail, interactionId?]');
    const [name, detail, id] = event as unknown[];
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
      if (seen.size > 128) seen.delete(seen.values().next().value!);
    }
    const entry = event as NativeEvent;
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
function initialize(): Promise<void> {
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
    void initialization.catch((error: unknown) =>
      console.error('FCM: initialization failed', error),
    );
  }
  return initialization;
}
function drain(name: EventName): void {
  if (!target.hasListeners(name)) return;
  const buffered = waiting.filter(([event]) => event === name);
  for (let index = waiting.length - 1; index >= 0; index--)
    if (waiting[index]![0] === name) waiting.splice(index, 1);
  for (const [, detail] of buffered)
    target.dispatchEvent(new CustomEvent(name, { detail }));
}
function listen<T>(
  name: EventName,
  callback: (detail: T) => void,
  options: { once?: boolean } = {},
): IDisposable {
  const handler = (event: Event) => callback((event as CustomEvent<T>).detail);
  target.addEventListener(name, handler, {
    passive: true,
    once: options.once ?? false,
  });
  return { dispose: () => target.removeEventListener(name, handler) };
}

export class FCMPlugin {
  public readonly eventTarget: EventTarget = target;
  constructor() {
    void initialize();
  }
  private async call(action: string, args: unknown[] = []): Promise<unknown> {
    await initialize();
    return exec(action, args);
  }
  private async nothing(action: string, args: unknown[] = []): Promise<void> {
    await this.call(action, args);
  }
  private async boolean(
    action: string,
    args: unknown[] = [],
  ): Promise<boolean> {
    const result = await this.call(action, args);
    if (typeof result === 'boolean') return result;
    if (result === 0 || result === 1) return result === 1;
    throw new Error(`FCM ${action}: expected a boolean native response`);
  }
  private async token(action: string): Promise<string> {
    const result = await this.call(action);
    if (typeof result !== 'string' || !result)
      throw new Error(
        `FCM ${action}: token unavailable; check registration and Firebase configuration`,
      );
    return result;
  }
  clearAllNotifications(): Promise<void> {
    return this.nothing('clearAllNotifications');
  }
  createNotificationChannel(config: IChannelConfiguration): Promise<void> {
    return cordova().platformId === 'android'
      ? this.nothing('createNotificationChannel', [config])
      : Promise.resolve();
  }
  deleteInstanceId(): Promise<void> {
    return this.nothing('deleteInstanceId');
  }
  getAPNSToken(): Promise<string> {
    return cordova().platformId === 'ios'
      ? this.token('getAPNSToken')
      : Promise.resolve('');
  }
  async getInitialPushPayload(): Promise<INotificationPayload | null> {
    const result = await this.call('getInitialPushPayload');
    if (result === null || payload(result)) return result;
    throw new Error('FCM getInitialPushPayload: expected a payload or null');
  }
  getToken(): Promise<string> {
    return this.token('getToken');
  }
  hasPermission(): Promise<boolean> {
    return this.boolean('hasPermission');
  }
  requestPushPermission(
    options?: IRequestPushPermissionOptions,
  ): Promise<boolean> {
    return this.boolean('requestPushPermission', [
      options?.ios9Support?.timeout ?? 10,
      options?.ios9Support?.interval ?? 0.3,
    ]);
  }
  subscribeToTopic(topic: string): Promise<void> {
    return this.nothing('subscribeToTopic', [topic]);
  }
  unsubscribeFromTopic(topic: string): Promise<void> {
    return this.nothing('unsubscribeFromTopic', [topic]);
  }
  onNotification(
    callback: (payload: INotificationPayload) => void,
    options?: { once?: boolean },
  ): IDisposable {
    return listen('notification', callback, options);
  }
  onTokenRefresh(
    callback: (token: string) => void,
    options?: { once?: boolean },
  ): IDisposable {
    return listen('tokenRefresh', callback, options);
  }
}
export const FCM = new FCMPlugin();
export default FCM;
