import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import fixtures from '../fixtures/payloads.json';
const require = createRequire(import.meta.url);
const entry = require.resolve('../../www/FCMPlugin.js');
let FCM, exec, calls, events, readyFailure;
const flush = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
function load(platform = 'android', failReady = false) {
  delete require.cache[entry];
  calls = [];
  exec = vi.fn((success, failure, service, action, args) => {
    calls.push({ success, failure, service, action, args });
    if (action === 'ready') {
      if (failReady) failure(readyFailure);
      else success();
    }
    if (action === 'startJsEventBridge') events = success;
  });
  vi.stubGlobal('window', { cordova: { exec, platformId: platform } });
  vi.stubGlobal('document', { createElement: () => new EventTarget() });
  FCM = require(entry);
  return FCM;
}
beforeEach(async () => {
  readyFailure = { message: 'missing config' };
  load();
  await flush();
});
afterEach(() => vi.unstubAllGlobals());
const methodCases = [
  ['clearAllNotifications', [], [], undefined, undefined],
  [
    'createNotificationChannel',
    [{ id: 'news', name: 'News' }],
    [{ id: 'news', name: 'News' }],
    undefined,
    undefined,
  ],
  ['deleteInstanceId', [], [], undefined, undefined],
  ['getToken', [], [], 'fcm-token', 'fcm-token'],
  ['getInitialPushPayload', [], [], null, null],
  ['hasPermission', [], [], true, true],
  ['requestPushPermission', [], [10, 0.3], false, false],
  ['subscribeToTopic', ['news'], ['news'], undefined, undefined],
  ['unsubscribeFromTopic', ['news'], ['news'], undefined, undefined],
];
describe('public native action compatibility', () => {
  it.each(methodCases)(
    '%s serializes and resolves',
    async (method, args, nativeArgs, response, result) => {
      const promise = FCM[method](...args);
      await flush();
      const call = calls.at(-1);
      expect(call.service).toBe('FCMPlugin');
      expect(call.action).toBe(method);
      expect(call.args).toEqual(nativeArgs);
      call.success(response);
      await expect(promise).resolves.toEqual(result);
    },
  );
  it.each(methodCases)(
    '%s preserves native rejection',
    async (method, args) => {
      const promise = FCM[method](...args);
      await flush();
      const reason = { message: 'network unavailable' };
      calls.at(-1).failure(reason);
      await expect(promise).rejects.toEqual(reason);
    },
  );
  it('supports actual APNs tokens on iOS and errors', async () => {
    load('ios');
    const promise = FCM.getAPNSToken();
    await flush();
    expect(calls.at(-1).action).toBe('getAPNSToken');
    calls.at(-1).success('ab01');
    await expect(promise).resolves.toBe('ab01');
    const failing = FCM.getAPNSToken();
    await flush();
    calls.at(-1).failure('APNs not registered');
    await expect(failing).rejects.toBe('APNs not registered');
  });
  it('returns Android APNs empty string without native call', async () => {
    const count = calls.length;
    await expect(FCM.getAPNSToken()).resolves.toBe('');
    expect(calls).toHaveLength(count);
  });
  it('creates no channel on iOS', async () => {
    load('ios');
    await flush();
    const count = calls.length;
    await expect(
      FCM.createNotificationChannel({ id: 'n', name: 'N' }),
    ).resolves.toBeUndefined();
    expect(calls).toHaveLength(count);
  });
  it('accepts legacy permission polling options without changing serialization', async () => {
    load('ios');
    const promise = FCM.requestPushPermission({
      ios9Support: { timeout: 4, interval: 0.2 },
    });
    await flush();
    expect(calls.at(-1).args).toEqual([4, 0.2]);
    calls.at(-1).success(true);
    await expect(promise).resolves.toBe(true);
  });
  it.each([0, 1, true, false])(
    'maps permission %s to boolean',
    async (result) => {
      const promise = FCM.hasPermission();
      await flush();
      calls.at(-1).success(result);
      await expect(promise).resolves.toBe(Boolean(result));
    },
  );
  it.each([
    'getToken',
    'getInitialPushPayload',
    'hasPermission',
    'requestPushPermission',
  ])('rejects invalid %s responses', async (method) => {
    const promise = FCM[method]();
    await flush();
    calls.at(-1).success(undefined);
    await expect(promise).rejects.toThrow();
  });
  it('normalizes declared void operations even if legacy iOS returns a topic', async () => {
    const promise = FCM.subscribeToTopic('news');
    await flush();
    calls.at(-1).success('news');
    await expect(promise).resolves.toBeUndefined();
  });
  it('propagates initialization errors instead of calling more native actions', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    load('android', true);
    await expect(FCM.getToken()).rejects.toEqual(readyFailure);
    expect(calls.map((call) => call.action)).toEqual(['ready']);
    vi.restoreAllMocks();
  });
});
describe('event bridge', () => {
  it('initializes one native bridge across constructed instances and named/default exports', async () => {
    expect(FCM.FCM).toBe(FCM);
    expect(FCM.default).toBe(FCM);
    const instance = new FCM.FCMPlugin();
    const a = instance.onNotification(vi.fn());
    const b = FCM.onTokenRefresh(vi.fn());
    await flush();
    expect(calls.map((call) => call.action)).toEqual([
      'ready',
      'startJsEventBridge',
    ]);
    a.dispose();
    b.dispose();
  });
  it('uses CustomEvent.detail, independently disposable listeners, and once', () => {
    const a = vi.fn(),
      b = vi.fn(),
      c = vi.fn(),
      raw = vi.fn();
    FCM.onNotification(a, { once: true });
    const listener = FCM.onNotification(b);
    FCM.onNotification(c);
    FCM.eventTarget.addEventListener('notification', raw);
    const payload = { wasTapped: false, id: '007' };
    events(JSON.stringify(['notification', payload, 'a']));
    listener.dispose();
    listener.dispose();
    events(JSON.stringify(['notification', payload, 'b']));
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    expect(c).toHaveBeenCalledTimes(2);
    expect(raw.mock.calls[0][0].detail).toEqual(payload);
  });
  it('keeps token events separate', () => {
    const token = vi.fn(),
      notification = vi.fn();
    FCM.onTokenRefresh(token);
    FCM.onNotification(notification);
    events(JSON.stringify(['tokenRefresh', 'quoted"token', 't']));
    expect(token).toHaveBeenCalledWith('quoted"token');
    expect(notification).not.toHaveBeenCalled();
  });
  it('buffers early events in order and drains once to synchronous subscribers', async () => {
    events(['notification', { wasTapped: true, id: '1' }, 'first']);
    events(['notification', { wasTapped: false, id: '2' }, 'second']);
    const a = vi.fn(),
      b = vi.fn();
    FCM.onNotification(a);
    FCM.onNotification(b);
    await flush();
    expect(a.mock.calls.map(([value]) => value.id)).toEqual(['1', '2']);
    expect(b).toHaveBeenCalledTimes(2);
    const late = vi.fn();
    FCM.onNotification(late);
    await flush();
    expect(late).not.toHaveBeenCalled();
  });
  it('bounds buffering to 64 events and honors disposal before draining', async () => {
    for (let i = 0; i < 70; i++)
      events(['notification', { wasTapped: false, id: i }, String(i)]);
    const removed = vi.fn();
    FCM.onNotification(removed).dispose();
    const listener = vi.fn();
    FCM.onNotification(listener);
    await flush();
    expect(removed).not.toHaveBeenCalled();
    expect(listener).toHaveBeenCalledTimes(64);
    expect(listener.mock.calls[0][0].id).toBe(6);
  });
  it('deduplicates interaction IDs, never payload equality or message IDs', () => {
    const callback = vi.fn();
    FCM.onNotification(callback);
    const event = [
      'notification',
      { wasTapped: true, 'google.message_id': 'same' },
      'interaction1',
    ];
    events(event);
    events(event);
    events([event[0], event[1], 'interaction2']);
    expect(callback).toHaveBeenCalledTimes(2);
  });
  it('accepts legacy two-element events', () => {
    const callback = vi.fn();
    FCM.onTokenRefresh(callback);
    events('["tokenRefresh","abc"]');
    expect(callback).toHaveBeenCalledWith('abc');
  });
  it('reports malformed events and bridge failures without invoking listeners', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const callback = vi.fn();
    FCM.onNotification(callback);
    for (const bad of [
      '{',
      null,
      ['unexpected', {}],
      ['notification', {}],
      ['tokenRefresh', null],
      ['notification', { wasTapped: true }, 5],
    ])
      events(bad);
    calls
      .find((call) => call.action === 'startJsEventBridge')
      .failure('bridge closed');
    expect(callback).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(7);
    error.mockRestore();
  });
  it.each(fixtures)('preserves fixture: $name', (fixture) => {
    const callback = vi.fn();
    FCM.onNotification(callback);
    events(['notification', fixture.expected, fixture.name]);
    expect(callback).toHaveBeenCalledWith(fixture.expected);
  });
  it('initial lookup does not consume or suppress the notification event', async () => {
    const value = fixtures.find((f) => f.name === 'cold-start tap').expected;
    const listener = vi.fn();
    FCM.onNotification(listener);
    events(['notification', value, 'initial']);
    for (let i = 0; i < 2; i++) {
      const promise = FCM.getInitialPushPayload();
      await flush();
      calls.at(-1).success(value);
      await expect(promise).resolves.toEqual(value);
    }
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('raw EventTarget coexistence', () => {
  it('does not buffer and redispatch an event already delivered to a raw listener', async () => {
    const raw = vi.fn(),
      api = vi.fn();
    FCM.eventTarget.addEventListener('notification', raw);
    events(['notification', { wasTapped: true }, 'raw1']);
    FCM.onNotification(api);
    await flush();
    expect(raw).toHaveBeenCalledTimes(1);
    expect(api).not.toHaveBeenCalled();
  });
  it('tracks DOM listener identity, capture, once, objects, and abort signals', async () => {
    const raw = vi.fn();
    const controller = new AbortController();
    FCM.eventTarget.addEventListener('tokenRefresh', raw, { once: true });
    FCM.eventTarget.addEventListener('tokenRefresh', raw, { once: true });
    events(['tokenRefresh', 'first', 't1']);
    events(['tokenRefresh', 'buffered', 't2']);
    expect(raw).toHaveBeenCalledTimes(1);
    const object = { handleEvent: vi.fn() };
    FCM.eventTarget.addEventListener('tokenRefresh', object, {
      capture: true,
      signal: controller.signal,
    });
    await flush();
    expect(object.handleEvent).toHaveBeenCalledTimes(1);
    controller.abort();
    events(['tokenRefresh', 'after abort', 't3']);
    expect(object.handleEvent).toHaveBeenCalledTimes(1);
    FCM.eventTarget.removeEventListener('tokenRefresh', object, true);
  });
  it('preserves old-before-new ordering when a new event races startup buffer draining', async () => {
    events(['notification', { wasTapped: true, id: 'early' }, 'early']);
    const callback = vi.fn();
    FCM.onNotification(callback);
    events(['notification', { wasTapped: false, id: 'new' }, 'new']);
    await flush();
    expect(callback.mock.calls.map(([value]) => value.id)).toEqual([
      'early',
      'new',
    ]);
  });
});
