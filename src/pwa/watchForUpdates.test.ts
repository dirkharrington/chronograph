import { describe, expect, it, vi } from 'vitest';
import {
  UPDATE_CHECK_INTERVAL_MS,
  browserUpdateEnv,
  watchForUpdates,
  type UpdateEnv,
} from './watchForUpdates';

function fakeEnv() {
  const docL = new Map<string, () => void>();
  const winL = new Map<string, (e: Event) => void>();
  const state = {
    visible: 'visible',
    online: true,
    tick: undefined as (() => void) | undefined,
    cleared: [] as number[],
  };
  const env: UpdateEnv = {
    doc: {
      get visibilityState() {
        return state.visible as DocumentVisibilityState;
      },
      addEventListener: ((t: string, f: () => void) => {
        docL.set(t, f);
      }) as unknown as Document['addEventListener'],
      removeEventListener: ((t: string) => {
        docL.delete(t);
      }) as Document['removeEventListener'],
    },
    win: {
      addEventListener: (t: string, f: (e: Event) => void) => {
        winL.set(t, f);
      },
      removeEventListener: ((t: string) => {
        winL.delete(t);
      }) as Window['removeEventListener'],
    },
    isOnline: () => state.online,
    setInterval: (fn, ms) => {
      expect(ms).toBe(UPDATE_CHECK_INTERVAL_MS);
      state.tick = fn;
      // Any id will do: it only has to come back out through clearInterval.
      return 7;
    },
    clearInterval: (id) => {
      state.cleared.push(id);
    },
  };
  return { env, state, docL, winL };
}

describe('watchForUpdates', () => {
  it('checks on visible, persisted pageshow, online and the hourly tick; not when hidden or non-persisted', () => {
    const f = fakeEnv();
    const update = vi.fn(() => Promise.resolve());
    watchForUpdates({ update }, f.env);
    f.docL.get('visibilitychange')?.();
    expect(update).toHaveBeenCalledTimes(1);
    f.state.visible = 'hidden';
    f.docL.get('visibilitychange')?.();
    f.state.tick?.();
    expect(update).toHaveBeenCalledTimes(1);
    f.state.visible = 'visible';
    f.state.tick?.();
    expect(update).toHaveBeenCalledTimes(2);
    f.winL.get('pageshow')?.({ persisted: false } as PageTransitionEvent);
    expect(update).toHaveBeenCalledTimes(2);
    f.winL.get('pageshow')?.({ persisted: true } as PageTransitionEvent);
    expect(update).toHaveBeenCalledTimes(3);
    f.winL.get('online')?.(new Event('online'));
    expect(update).toHaveBeenCalledTimes(4);
  });

  it('skips while offline and swallows a failed update', async () => {
    const f = fakeEnv();
    const update = vi.fn(() => Promise.reject(new Error('net')));
    watchForUpdates({ update }, f.env);
    f.state.online = false;
    f.state.tick?.();
    expect(update).not.toHaveBeenCalled();
    f.state.online = true;
    f.state.tick?.();
    expect(update).toHaveBeenCalledTimes(1);
    await Promise.resolve();
  });

  it('cleanup removes listeners and the interval', () => {
    const f = fakeEnv();
    const stop = watchForUpdates({ update: () => Promise.resolve() }, f.env);
    stop();
    expect(f.docL.size).toBe(0);
    expect(f.winL.size).toBe(0);
    expect(f.state.cleared).toEqual([7]);
  });
});

describe('browserUpdateEnv', () => {
  it('wraps the real window, document and navigator', () => {
    vi.useFakeTimers();
    const env = browserUpdateEnv();
    expect(env.isOnline()).toBe(navigator.onLine);
    const fn = vi.fn();
    const id = env.setInterval(fn, 10);
    vi.advanceTimersByTime(25);
    expect(fn).toHaveBeenCalledTimes(2);
    env.clearInterval(id);
    vi.advanceTimersByTime(25);
    expect(fn).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});
