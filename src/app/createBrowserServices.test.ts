/* eslint-disable @typescript-eslint/unbound-method -- store and controller methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../settings/settingsStore';
import { settingsKey } from '../storage/keys';
import {
  createAudioPorts,
  createBrowserServices,
  createStorageEvents,
} from './createBrowserServices';

type Over = Record<string, unknown>;

/** A Window stand-in that forwards events and timers to the jsdom window, with per-test overrides. */
function makeWin(over: Over = {}): Window {
  const win: Over = {
    document,
    crypto: window.crypto,
    navigator: {},
    localStorage: window.localStorage,
    setTimeout: (cb: () => void, ms: number) => window.setTimeout(cb, ms),
    clearTimeout: (h: number) => window.clearTimeout(h),
    addEventListener: (t: string, l: EventListener) => window.addEventListener(t, l),
    removeEventListener: (t: string, l: EventListener) => window.removeEventListener(t, l),
    focus: vi.fn(),
    fetch: vi.fn(),
  };
  for (const [key, value] of Object.entries(over)) {
    Object.defineProperty(win, key, {
      value,
      configurable: true,
      enumerable: true,
      writable: true,
    });
  }
  return win as unknown as Window;
}

const settingsPayload = JSON.stringify(settingsKey.encode({ ...DEFAULT_SETTINGS, volume: 33 }));

beforeEach(() => {
  window.localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('storage event adapter', () => {
  function listen(win: Window) {
    const services = createBrowserServices(win);
    const seen: number[] = [];
    services.storage.onExternalChange(settingsKey, (value) => seen.push(value.volume));
    const fire = (area: Storage | null) =>
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: settingsKey.key,
          newValue: settingsPayload,
          storageArea: area,
        }),
      );
    return { services, seen, fire };
  }

  it('delivers localStorage events', () => {
    const { seen, fire } = listen(makeWin());
    fire(window.localStorage);
    expect(seen).toEqual([33]);
  });

  it('drops sessionStorage events (storageArea is not localStorage)', () => {
    const { seen, fire } = listen(makeWin());
    fire(window.sessionStorage);
    fire(null);
    expect(seen).toEqual([]);
  });

  it('delivers nothing when reading localStorage throws', () => {
    const win = makeWin();
    Object.defineProperty(win, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
    const { seen, fire } = listen(win);
    fire(window.localStorage);
    expect(seen).toEqual([]);
  });

  it('stops delivering after unsubscribe', () => {
    const events = createStorageEvents(makeWin());
    const seen: (string | null)[] = [];
    const off = events.onStorage((key) => seen.push(key));
    const fire = () =>
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'k', storageArea: window.localStorage }),
      );
    fire();
    off();
    fire();
    expect(seen).toEqual(['k']);
  });
});

describe('createBrowserServices', () => {
  it('wires the clock and scheduler to the window', () => {
    const services = createBrowserServices(makeWin());
    vi.setSystemTime(5_000);
    expect(services.clock.now()).toBe(5_000);
    const cb = vi.fn();
    services.scheduler.setTimeout(cb, 100);
    vi.advanceTimersByTime(100);
    expect(cb).toHaveBeenCalledTimes(1);
    const never = vi.fn();
    services.scheduler.clearTimeout(services.scheduler.setTimeout(never, 100));
    vi.advanceTimersByTime(200);
    expect(never).not.toHaveBeenCalled();
  });

  it('reports visibility and wakes on visibilitychange, pageshow and focus', () => {
    const services = createBrowserServices(makeWin());
    const state = vi.spyOn(document, 'visibilityState', 'get');
    state.mockReturnValue('hidden');
    expect(services.visibility.isVisible()).toBe(false);
    const wake = vi.fn();
    const off = services.visibility.onWake(wake);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(wake).not.toHaveBeenCalled();
    state.mockReturnValue('visible');
    expect(services.visibility.isVisible()).toBe(true);
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('pageshow'));
    window.dispatchEvent(new Event('focus'));
    expect(wake).toHaveBeenCalledTimes(3);
    off();
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(wake).toHaveBeenCalledTimes(3);
  });

  it('runs on a blocked localStorage as an unavailable store', () => {
    const win = makeWin();
    Object.defineProperty(win, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
    expect(createBrowserServices(win).storage.status).toBe('unavailable');
  });

  it('creates presets with window.crypto ids', () => {
    const services = createBrowserServices(makeWin());
    services.presets.add({ label: 'tea', durationSeconds: 240 });
    expect(services.presets.getSnapshot().items.at(-1)?.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('creates recents with window.crypto ids', () => {
    const services = createBrowserServices(makeWin());
    services.recents.add({ label: 'tea', durationSeconds: 240 });
    expect(services.recents.getSnapshot()[0]?.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('has a placeholder announce (the provider owns the live region)', () => {
    expect(createBrowserServices(makeWin()).announce('x')).toBeUndefined();
  });

  it('silences the alarm when the timer controller is disposed', () => {
    const services = createBrowserServices(makeWin());
    document.title = 'Chronograph';
    services.timer.start({ label: 'tea', durationSeconds: 1 });
    vi.advanceTimersByTime(1_000);
    expect(services.timer.getSnapshot().state.status).toBe('ringing');
    expect(document.title).toBe("Time's up: tea");
    services.timer.dispose();
    expect(document.title).toBe('Chronograph');
    vi.advanceTimersByTime(5_000);
    expect(document.title).toBe('Chronograph');
  });

  it('silences the alarm when the ringing timer is stopped', () => {
    const services = createBrowserServices(makeWin());
    services.timer.start({ label: 'tea', durationSeconds: 1 });
    vi.advanceTimersByTime(1_000);
    expect(document.title).toBe("Time's up: tea");
    services.timer.stop();
    expect(document.title).toBe('Chronograph');
    services.timer.dispose();
  });

  it('builds the notifier from window.Notification and the service worker registration', async () => {
    const shown: unknown[] = [];
    const instances: { onclick: (() => void) | null; close: () => void }[] = [];
    class Throwing {
      static permission = 'granted';
      static requestPermission = () => Promise.resolve('granted');
      onclick: (() => void) | null = null;
      close = vi.fn();
      constructor() {
        throw new TypeError('Illegal constructor');
      }
    }
    const showNotification = vi.fn((...args: unknown[]) => {
      shown.push(args);
      return Promise.resolve();
    });
    const win = makeWin({
      Notification: Throwing,
      navigator: {
        serviceWorker: { getRegistration: () => Promise.resolve({ showNotification }) },
      },
    });
    const services = createBrowserServices(win);
    expect(services.notifier.permission()).toBe('granted');
    services.notifier.show('Time is up', 'tea');
    await vi.advanceTimersByTimeAsync(0);
    expect(shown).toHaveLength(1);

    class Working {
      static permission = 'granted';
      static requestPermission = () => Promise.resolve('granted');
      onclick: (() => void) | null = null;
      close = vi.fn();
      constructor() {
        instances.push(this);
      }
    }
    const win2 = makeWin({ Notification: Working });
    createBrowserServices(win2).notifier.show('a', 'b');
    instances[0]?.onclick?.();
    expect(win2.focus).toHaveBeenCalled();
  });

  it('has no notifier support when the browser lacks it', () => {
    const services = createBrowserServices(makeWin());
    expect(services.notifier.permission()).toBe('unsupported');
    const win = makeWin({ Notification: undefined });
    expect(createBrowserServices(win).notifier.permission()).toBe('unsupported');
  });

  it('resolves no registration without a service worker', async () => {
    class Throwing {
      static permission = 'granted';
      constructor() {
        throw new TypeError('x');
      }
    }
    const services = createBrowserServices(makeWin({ Notification: Throwing }));
    services.notifier.show('a', 'b');
    await vi.advanceTimersByTimeAsync(0);
    expect(services.notifier.permission()).toBe('granted');
  });
});

describe('createAudioPorts', () => {
  it('uses AudioContext, falls back to webkitAudioContext, else null', () => {
    class Ctx {}
    expect(createAudioPorts(makeWin({ AudioContext: Ctx })).createContext()).toBeInstanceOf(Ctx);
    expect(createAudioPorts(makeWin({ webkitAudioContext: Ctx })).createContext()).toBeInstanceOf(
      Ctx,
    );
    expect(createAudioPorts(makeWin()).createContext()).toBeNull();
  });

  it('creates a mono offline context, or throws when unsupported', () => {
    const calls: number[][] = [];
    class Offline {
      constructor(...args: number[]) {
        calls.push(args);
      }
    }
    expect(
      createAudioPorts(makeWin({ OfflineAudioContext: Offline })).createOfflineContext(100, 44100),
    ).toBeInstanceOf(Offline);
    expect(calls).toEqual([[1, 100, 44100]]);
    expect(() => createAudioPorts(makeWin()).createOfflineContext(1, 1)).toThrow('unavailable');
  });

  it('falls back to webkitOfflineAudioContext', () => {
    class Offline {}
    expect(
      createAudioPorts(makeWin({ webkitOfflineAudioContext: Offline })).createOfflineContext(1, 1),
    ).toBeInstanceOf(Offline);
  });

  it('sets the audio session to playback where it exists, once', () => {
    const audioSession = { type: 'auto' };
    createAudioPorts(makeWin({ navigator: { audioSession } })).prepareSession?.();
    expect(audioSession.type).toBe('playback');
    createAudioPorts(makeWin({ navigator: { audioSession } })).prepareSession?.();
    expect(audioSession.type).toBe('playback');
  });

  it('skips the audio session where the browser has none', () => {
    expect(() => createAudioPorts(makeWin()).prepareSession?.()).not.toThrow();
  });

  it('fetches sounds as ArrayBuffers and rejects on a failed response', async () => {
    const buffer = new ArrayBuffer(4);
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, arrayBuffer: () => Promise.resolve(buffer) })
      .mockResolvedValueOnce({ ok: false, status: 404 });
    const ports = createAudioPorts(makeWin({ fetch }));
    await expect(ports.fetchSound('/a.mp3')).resolves.toBe(buffer);
    await expect(ports.fetchSound('/b.mp3')).rejects.toThrow('404');
  });
});
