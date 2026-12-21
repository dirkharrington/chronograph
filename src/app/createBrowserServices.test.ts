/* eslint-disable @typescript-eslint/unbound-method -- store and controller methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../settings/settingsStore';
import { settingsKey } from '../storage/keys';
import {
  AUDIO_SESSION_POLICY,
  createAudioPorts,
  createBrowserServices,
  createStorageEvents,
} from './createBrowserServices';

type Over = Record<string, unknown>;
const baseNavigator = { userAgent: '', platform: '', maxTouchPoints: 0 };

/** A Window stand-in that forwards events and timers to the jsdom window, with per-test overrides. */
function makeWin(over: Over = {}): Window {
  const win: Over = {
    document,
    crypto: window.crypto,
    navigator: baseNavigator,
    localStorage: window.localStorage,
    setTimeout: (cb: () => void, ms: number) => window.setTimeout(cb, ms),
    clearTimeout: (h: number) => window.clearTimeout(h),
    addEventListener: (t: string, l: EventListener) => window.addEventListener(t, l),
    removeEventListener: (t: string, l: EventListener) => window.removeEventListener(t, l),
    focus: vi.fn(),
    fetch: vi.fn(),
  };
  for (const [key, given] of Object.entries(over)) {
    const value = key === 'navigator' ? { ...baseNavigator, ...(given as Over) } : given;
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

  it('re-reads the recents when the window wakes (B12b)', () => {
    const win = makeWin();
    const services = createBrowserServices(win);
    expect(services.recents.getSnapshot()).toEqual([]);
    win.localStorage.setItem(
      'chronograph.recents',
      JSON.stringify({
        version: 1,
        items: [
          {
            id: '6f1c2d4e-8a9b-4c3d-9e2f-1a2b3c4d5e6f',
            label: 'tea',
            durationSeconds: 240,
            lastUsedAtMs: 5,
          },
        ],
      }),
    );
    expect(services.recents.getSnapshot()).toEqual([]);
    window.dispatchEvent(new Event('focus'));
    expect(services.recents.getSnapshot()).toHaveLength(1);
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

  it('reads the device from the window navigator', () => {
    const iphone = {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)',
      platform: 'iPhone',
      maxTouchPoints: 5,
      audioSession: { type: 'auto' },
    };
    expect(createBrowserServices(makeWin({ navigator: iphone })).device).toEqual({
      appleTouch: true,
      mobile: true,
      audioSession: true,
      altDigitsTaken: false,
    });
    expect(createBrowserServices(makeWin()).device).toEqual({
      appleTouch: false,
      mobile: false,
      audioSession: false,
      altDigitsTaken: false,
    });
  });

  it('has a placeholder announce (the provider owns the live region)', () => {
    expect(createBrowserServices(makeWin()).announce('x')).toBeUndefined();
  });

  it('gives a focus view store whose enter() works without fullscreen (jsdom)', () => {
    const services = createBrowserServices(makeWin());
    expect(services.focusView.enter()).toBe(true);
    expect(services.focusView.getSnapshot()).toEqual({ on: true, fullscreen: false });
  });

  it('keeps the screen awake in focus view only when the navigator has a wake lock', async () => {
    const jsdomServices = createBrowserServices(makeWin());
    expect(jsdomServices.focusView.enter()).toBe(true);
    expect(jsdomServices.focusView.leave()).toBe(true);

    const sentinel = { released: false, release: vi.fn(() => Promise.resolve()) };
    const request = vi.fn(() => Promise.resolve(sentinel));
    const services = createBrowserServices(makeWin({ navigator: { wakeLock: { request } } }));
    expect(request).not.toHaveBeenCalled();
    services.focusView.enter();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith('screen');
    await Promise.resolve();
    await Promise.resolve();
    services.focusView.leave();
    expect(sentinel.release).toHaveBeenCalledTimes(1);
  });

  it('starts the tab indicator: icon and badge follow the timer', () => {
    const link = document.createElement('link');
    link.setAttribute('rel', 'icon');
    link.setAttribute('href', '/icons/favicon.svg');
    document.head.append(link);
    const setAppBadge = vi.fn(() => Promise.resolve());
    const clearAppBadge = vi.fn(() => Promise.resolve());
    const services = createBrowserServices(makeWin({ navigator: { setAppBadge, clearAppBadge } }));
    const href = () => document.querySelector('link[rel="icon"]')?.getAttribute('href');
    const base = import.meta.env.BASE_URL;
    expect(clearAppBadge).toHaveBeenCalledTimes(1);
    services.timer.start({ label: null, durationSeconds: 240 });
    // The default progress direction is 'fill' (B20), so a new timer shows the empty-ring start icon.
    expect(href()).toBe(`${base}icons/favicon-progress-0.svg`);
    expect(setAppBadge).toHaveBeenLastCalledWith(4);
    services.timer.stop(services.timer.getSnapshot().timers[0]!.id);
    expect(href()).toBe(`${base}icons/favicon.svg`);
    link.remove();
    services.timer.dispose();
  });

  it('runs the tab indicator without a Badging API', () => {
    const services = createBrowserServices(makeWin());
    expect(() => services.timer.start({ label: null, durationSeconds: 60 })).not.toThrow();
    services.timer.dispose();
  });

  it('silences the alarm when the timer controller is disposed', () => {
    const services = createBrowserServices(makeWin());
    document.title = 'Chronograph';
    services.timer.start({ label: 'tea', durationSeconds: 1 });
    vi.advanceTimersByTime(1_000);
    expect(services.timer.getSnapshot().timers[0]?.state.status).toBe('ringing');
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
    services.timer.stop(services.timer.getSnapshot().timers[0]!.id);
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

  it('claims playback where audioSession exists, once, and releases to auto', () => {
    const sets: string[] = [];
    let type = 'auto';
    const audioSession = {
      get type() {
        return type;
      },
      set type(value: string) {
        sets.push(value);
        type = value;
      },
    };
    const { session } = createAudioPorts(makeWin({ navigator: { audioSession } }));
    session.claim();
    expect(type).toBe('playback');
    session.claim();
    expect(sets).toEqual(['playback']);
    session.release();
    expect(type).toBe('auto');
    expect(sets).toEqual(['playback', 'auto']);
  });

  it('skips the audio session where the browser has none, and survives a throwing setter', () => {
    const { session } = createAudioPorts(makeWin());
    expect(() => {
      session.claim();
      session.release();
    }).not.toThrow();
    const setter = vi.fn<(value: string) => void>(() => {
      throw new Error('InvalidStateError');
    });
    const audioSession = {
      get type() {
        return 'auto';
      },
      set type(value: string) {
        setter(value);
      },
    };
    const ports = createAudioPorts(makeWin({ navigator: { audioSession } }));
    expect(() => ports.session.claim()).not.toThrow();
    expect(setter).toHaveBeenCalledWith('playback');
    const stuck = {
      get type() {
        return 'playback';
      },
      set type(value: string) {
        setter(value);
      },
    };
    expect(() =>
      createAudioPorts(makeWin({ navigator: { audioSession: stuck } })).session.release(),
    ).not.toThrow();
    expect(setter).toHaveBeenCalledWith('auto');
  });

  it('ships a known session policy', () => {
    expect(['on-sound', 'while-armed']).toContain(AUDIO_SESSION_POLICY);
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

describe('audio session policy wiring', () => {
  function sessionWin() {
    const state = { type: 'auto', sets: 0 };
    const audioSession = {
      get type() {
        return state.type;
      },
      set type(value: string) {
        state.type = value;
        state.sets += 1;
      },
    };
    class FakeAudioContext {
      state = 'suspended';
      currentTime = 0;
      sampleRate = 1000;
      destination = {};
      resume() {
        this.state = 'running';
        return Promise.resolve();
      }
      createGain() {
        return { gain: { value: 1 }, connect() {}, disconnect() {} };
      }
      createBufferSource() {
        return { connect() {}, disconnect() {}, start() {}, stop() {} };
      }
      createBuffer() {
        return {};
      }
    }
    return { state, win: makeWin({ navigator: { audioSession }, AudioContext: FakeAudioContext }) };
  }

  it('claims at Start and releases at Stop under while-armed', () => {
    const { state, win } = sessionWin();
    const services = createBrowserServices(win, { sessionPolicy: 'while-armed' });
    expect(state.type).toBe('auto');
    services.timer.start({ label: null, durationSeconds: 1 });
    expect(state.type).toBe('playback');
    services.timer.stop(services.timer.getSnapshot().timers[0]!.id);
    expect(state.type).toBe('auto');
    services.timer.dispose();
  });

  it('claims only when the ring starts under on-sound', () => {
    const { state, win } = sessionWin();
    const services = createBrowserServices(win, { sessionPolicy: 'on-sound' });
    services.timer.start({ label: null, durationSeconds: 1 });
    expect(state.type).toBe('auto');
    vi.advanceTimersByTime(1_000);
    expect(state.type).toBe('playback');
    services.timer.stop(services.timer.getSnapshot().timers[0]!.id);
    expect(state.type).toBe('auto');
    services.timer.dispose();
  });

  it('arms for a timer restored at boot', () => {
    const { state, win } = sessionWin();
    const first = createBrowserServices(win, { sessionPolicy: 'while-armed' });
    first.timer.start({ label: null, durationSeconds: 60 });
    first.timer.dispose();
    state.type = 'auto';
    const second = createBrowserServices(win, { sessionPolicy: 'while-armed' });
    expect(state.type).toBe('playback');
    second.timer.dispose();
  });

  it('stops following the timer after dispose', () => {
    const { state, win } = sessionWin();
    const services = createBrowserServices(win, { sessionPolicy: 'while-armed' });
    services.timer.dispose();
    const before = state.sets;
    services.timer.start({ label: null, durationSeconds: 5 });
    expect(state.sets).toBe(before);
  });
});
