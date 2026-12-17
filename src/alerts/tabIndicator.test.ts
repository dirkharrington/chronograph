import { describe, expect, it, vi } from 'vitest';
import type { TimerState } from '../domain/timerMachine';
import { FakeClock } from '../test/fakes/fakeClock';
import { FakeVisibility } from '../test/fakes/fakeVisibility';
import { ManualScheduler } from '../test/fakes/manualScheduler';
import {
  createTabIndicatorPort,
  startTabIndicator,
  tabIconFile,
  tabIndicatorFor,
  TAB_INDICATOR_INTERVAL_MS,
  type TabIcon,
} from './tabIndicator';

const SEG = 80_000;
const spec = { label: 'Tea', durationSeconds: 80 };
type Running = Extract<TimerState, { status: 'running' }>;
const running = (endsAtMs: number, segmentMs = SEG): Running => ({
  status: 'running',
  timer: spec,
  endsAtMs,
  segmentMs,
});
const paused = (remainingMs: number): TimerState => ({
  status: 'paused',
  timer: spec,
  remainingMs,
  segmentMs: SEG,
});
const ringing: TimerState = { status: 'ringing', timer: spec, endedAtMs: 0 };

describe('tabIndicatorFor', () => {
  it('(1) maps remaining time to eighths and minutes', () => {
    const at = (remaining: number) => tabIndicatorFor(running(remaining), 0);
    expect(at(80_000)).toEqual({ icon: 8, badge: 2 });
    expect(at(70_001).icon).toBe(8);
    expect(at(70_000).icon).toBe(7);
    expect(at(10_001).icon).toBe(2);
    expect(at(10_000).icon).toBe(1);
    expect(at(1)).toEqual({ icon: 1, badge: 1 });
    expect(tabIndicatorFor(running(0), 5)).toEqual({ icon: 1, badge: 1 });
    expect(tabIndicatorFor(paused(70_000), 0).icon).toBe(7);
    expect(tabIndicatorFor(paused(60_001), 0).badge).toBe(2);
    expect(tabIndicatorFor(paused(60_000), 0).badge).toBe(1);
    expect(tabIndicatorFor(running(1, 0), 0).icon).toBe(8);
    expect(tabIndicatorFor(ringing, 0)).toEqual({ icon: 'alert', badge: 'flag' });
    expect(tabIndicatorFor({ status: 'idle' }, 0)).toEqual({ icon: 'idle', badge: null });
  });

  it('ignores the label', () => {
    const unlabelled: TimerState = { ...running(50_000), timer: { label: null, durationSeconds: 80 } };
    expect(tabIndicatorFor(unlabelled, 0)).toEqual(tabIndicatorFor(running(50_000), 0));
  });
});

describe('tabIconFile', () => {
  it('(2) names all ten icons', () => {
    const icons: TabIcon[] = ['idle', 'alert', 1, 2, 3, 4, 5, 6, 7, 8];
    expect(icons.map(tabIconFile)).toEqual([
      'favicon.svg',
      'favicon-alert.svg',
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `favicon-progress-${n}.svg`),
    ]);
  });
});

function setup() {
  const clock = new FakeClock(0);
  const scheduler = new ManualScheduler(clock);
  const visibility = new FakeVisibility();
  let state: TimerState = { status: 'idle' };
  const listeners = new Set<() => void>();
  const unsubscribe = vi.fn();
  const timer = {
    getSnapshot: () => ({ state }) as ReturnType<
      Parameters<typeof startTabIndicator>[0]['timer']['getSnapshot']
    >,
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => {
        unsubscribe();
        listeners.delete(l);
      };
    },
  };
  const port = { setIcon: vi.fn(), setBadge: vi.fn() };
  const stop = startTabIndicator({ timer, clock, scheduler, visibility, port });
  const set = (next: TimerState) => {
    state = next;
    for (const l of [...listeners]) l();
  };
  const notify = () => {
    for (const l of [...listeners]) l();
  };
  return { clock, scheduler, visibility, port, stop, set, notify, unsubscribe, listeners };
}

describe('startTabIndicator', () => {
  it('(3) boots idle with one clear and no icon call', () => {
    const s = setup();
    expect(s.port.setBadge).toHaveBeenCalledTimes(1);
    expect(s.port.setBadge).toHaveBeenCalledWith(null);
    expect(s.port.setIcon).not.toHaveBeenCalled();
    expect(s.scheduler.pendingCount).toBe(0);
  });

  it('applies a running state at once and arms one timeout', () => {
    const s = setup();
    s.set(running(SEG));
    expect(s.port.setIcon).toHaveBeenCalledWith('favicon-progress-8.svg');
    expect(s.port.setBadge).toHaveBeenLastCalledWith(2);
    expect(s.scheduler.pendingCount).toBe(1);
  });

  it('ignores display ticks with the same state object, not a new one', () => {
    const s = setup();
    const state = running(SEG);
    s.set(state);
    s.port.setIcon.mockClear();
    s.port.setBadge.mockClear();
    s.notify();
    expect(s.port.setIcon).not.toHaveBeenCalled();
    expect(s.port.setBadge).not.toHaveBeenCalled();
    s.set(running(SEG - 20_000));
    expect(s.port.setIcon).toHaveBeenCalledWith('favicon-progress-6.svg');
  });

  it('a fire re-arms and calls setIcon only when the step changed', () => {
    const s = setup();
    s.set(running(800_000, 800_000));
    s.port.setIcon.mockClear();
    s.scheduler.advance(TAB_INDICATOR_INTERVAL_MS);
    expect(s.port.setIcon).not.toHaveBeenCalled();
    expect(s.scheduler.pendingCount).toBe(1);
    s.scheduler.advance(90_000);
    expect(s.port.setIcon).toHaveBeenCalledTimes(1);
    expect(s.port.setIcon).toHaveBeenCalledWith('favicon-progress-7.svg');
    expect(s.scheduler.pendingCount).toBe(1);
  });

  it('ringing shows alert and flag with no timeout; stop restores idle', () => {
    const s = setup();
    s.set(running(SEG));
    s.set(ringing);
    expect(s.port.setIcon).toHaveBeenLastCalledWith('favicon-alert.svg');
    expect(s.port.setBadge).toHaveBeenLastCalledWith('flag');
    expect(s.scheduler.pendingCount).toBe(0);
    s.set({ status: 'idle' });
    expect(s.port.setIcon).toHaveBeenLastCalledWith('favicon.svg');
    expect(s.port.setBadge).toHaveBeenLastCalledWith(null);
  });

  it('wake re-applies the current state', () => {
    const s = setup();
    s.set(running(SEG));
    s.clock.advance(35_000);
    s.visibility.wake();
    expect(s.port.setIcon).toHaveBeenLastCalledWith('favicon-progress-5.svg');
  });

  it('stop() clears the timeout, unsubscribes and restores idle', () => {
    const s = setup();
    s.set(running(SEG));
    s.stop();
    expect(s.scheduler.pendingCount).toBe(0);
    expect(s.unsubscribe).toHaveBeenCalledTimes(1);
    expect(s.visibility.listenerCount).toBe(0);
    expect(s.port.setIcon).toHaveBeenLastCalledWith('favicon.svg');
    expect(s.port.setBadge).toHaveBeenLastCalledWith(null);
  });

  it('stop() while idle sets no icon', () => {
    const s = setup();
    s.stop();
    expect(s.port.setIcon).not.toHaveBeenCalled();
    expect(s.port.setBadge).toHaveBeenCalledTimes(2);
  });
});

describe('createTabIndicatorPort', () => {
  const makeDoc = (withLink = true) => {
    document.head.replaceChildren();
    if (withLink) {
      const link = document.createElement('link');
      link.setAttribute('rel', 'icon');
      link.setAttribute('href', '/b/icons/favicon.svg');
      document.head.append(link);
    }
    return document;
  };

  it('(4) setIcon swaps the href, skips repeats, tolerates no link', () => {
    const doc = makeDoc();
    const link = doc.querySelector('link[rel="icon"]')!;
    const spy = vi.spyOn(link, 'setAttribute');
    const port = createTabIndicatorPort({ doc, nav: {}, base: '/b/' });
    port.setIcon('favicon-alert.svg');
    expect(link.getAttribute('href')).toBe('/b/icons/favicon-alert.svg');
    port.setIcon('favicon-alert.svg');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(() => createTabIndicatorPort({ doc: makeDoc(false), nav: {}, base: '/b/' }).setIcon('x.svg')).not.toThrow();
    expect(document.querySelector('link')).toBeNull();
    const throwing = { querySelector: () => { throw new Error('boom'); } };
    expect(() => createTabIndicatorPort({ doc: throwing, nav: {}, base: '/' }).setIcon('x.svg')).not.toThrow();
  });

  it('setBadge calls the API as methods of nav and swallows failures', async () => {
    const nav = {
      setAppBadge: vi.fn(function (this: unknown) {
        return Promise.resolve();
      }),
      clearAppBadge: vi.fn(function (this: unknown) {
        return Promise.resolve();
      }),
    };
    const port = createTabIndicatorPort({ doc: document, nav, base: '/' });
    port.setBadge(3);
    expect(nav.setAppBadge).toHaveBeenLastCalledWith(3);
    port.setBadge('flag');
    expect(nav.setAppBadge).toHaveBeenLastCalledWith();
    port.setBadge(null);
    expect(nav.clearAppBadge).toHaveBeenCalledTimes(1);
    expect(nav.setAppBadge.mock.contexts[0]).toBe(nav);
    expect(nav.clearAppBadge.mock.contexts[0]).toBe(nav);

    const errorSpy = vi.spyOn(console, 'error');
    const warnSpy = vi.spyOn(console, 'warn');
    const bad = {
      setAppBadge: vi.fn(() => {
        throw new Error('sync');
      }),
      clearAppBadge: vi.fn(() => Promise.reject(new Error('async'))),
    };
    const badPort = createTabIndicatorPort({ doc: document, nav: bad, base: '/' });
    expect(() => badPort.setBadge(1)).not.toThrow();
    expect(() => badPort.setBadge(null)).not.toThrow();
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(bad.setAppBadge).toHaveBeenCalledTimes(1);
    expect(bad.clearAppBadge).toHaveBeenCalledTimes(1);
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('does nothing when the Badging API is missing', () => {
    const port = createTabIndicatorPort({ doc: document, nav: {}, base: '/' });
    expect(() => {
      port.setBadge(1);
      port.setBadge('flag');
      port.setBadge(null);
    }).not.toThrow();
  });
});
