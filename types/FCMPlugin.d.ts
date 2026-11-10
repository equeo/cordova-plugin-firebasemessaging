export interface IDisposable {
  dispose(): void;
}
export interface INotificationPayload {
  wasTapped: boolean;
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
  ios9Support?: {
    timeout?: number;
    interval?: number;
  };
}
declare global {
  interface Window {
    FCM: FCMPlugin;
  }
  var FCM: FCMPlugin;
}
export declare class FCMPlugin {
  readonly eventTarget: EventTarget;
  constructor();
  private call;
  private nothing;
  private boolean;
  private token;
  clearAllNotifications(): Promise<void>;
  createNotificationChannel(config: IChannelConfiguration): Promise<void>;
  deleteInstanceId(): Promise<void>;
  getAPNSToken(): Promise<string>;
  getInitialPushPayload(): Promise<INotificationPayload | null>;
  getToken(): Promise<string>;
  hasPermission(): Promise<boolean>;
  requestPushPermission(
    options?: IRequestPushPermissionOptions,
  ): Promise<boolean>;
  subscribeToTopic(topic: string): Promise<void>;
  unsubscribeFromTopic(topic: string): Promise<void>;
  onNotification(
    callback: (payload: INotificationPayload) => void,
    options?: {
      once?: boolean;
    },
  ): IDisposable;
  onTokenRefresh(
    callback: (token: string) => void,
    options?: {
      once?: boolean;
    },
  ): IDisposable;
}
export declare const FCM: FCMPlugin;
export default FCM;
