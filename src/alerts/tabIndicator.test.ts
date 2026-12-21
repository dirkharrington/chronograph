import { describe, expect, it, vi } from 'vitest';
import type { TimerState } from '../domain/timerMachine';
import type { ProgressDirection } from '../settings/settingsStore';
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
    const at = (remaining: number) => tabIndicatorFor(running(remaining), 0, 'drain');
    expect(at(80_000)).toEqual({ icon: 8, badge: 2 });
    expect(at(70_001).icon).toBe(8);
    expect(at(70_000).icon).toBe(7);
    expect(at(10_001).icon).toBe(2);
    expect(at(10_000).icon).toBe(1);
    expect(at(1)).toEqual({ icon: 1, badge: 1 });
    expect(tabIndicatorFor(running(0), 5, 'drain')).toEqual({ icon: 1, badge: 1 });
    expect(tabIndicatorFor(paused(70_000), 0, 'drain').icon).toBe(7);
    expect(tabIndicatorFor(paused(60_001), 0, 'drain').badge).toBe(2);
    expect(tabIndicatorFor(paused(60_000), 0, 'drain').badge).toBe(1);
    expect(tabIndicatorFor(running(1, 0), 0, 'drain').icon).toBe(8);
    expect(tabIndicatorFor(ringing, 0, 'drain')).toEqual({ icon: 'alert', badge: 'flag' });
    expect(tabIndicatorFor({ status: 'idle' }, 0, 'drain')).toEqual({ icon: 'idle', badge: null });
  });

  it("'fill' draws the eighths elapsed, mirroring 'drain' step for step", () => {
    const at = (remaining: number) => tabIndicatorFor(running(remaining), 0, 'fill');
    expect(at(80_000)).toEqual({ icon: 0, badge: 2 });
    expect(at(70_001).icon).toBe(0);
    expect(at(70_000).icon).toBe(1);
    expect(at(10_001).icon).toBe(6);
    expect(at(10_000).icon).toBe(7);
    expect(at(1)).toEqual({ icon: 7, badge: 1 });
    expect(tabIndicatorFor(paused(70_000), 0, 'fill').icon).toBe(1);
    expect(tabIndicatorFor(ringing, 0, 'fill')).toEqual({ icon: 'alert', badge: 'flag' });
    expect(tabIndicatorFor({ status: 'idle' }, 0, 'fill')).toEqual({ icon: 'idle', badge: null });
    for (const r of [80_000, 70_000, 40_000, 10_000, 1]) {
      const fill = tabIndicatorFor(running(r), 0, 'fill');
      const drain = tabIndicatorFor(running(r), 0, 'drain');
      expect([Number(fill.icon) + Number(drain.icon), fill.badge]).toEqual([8, drain.badge]);
    }
  });

  it('ignores the label', () => {
    const unlabelled: TimerState = {
      ...running(50_000),
      timer: { label: null, durationSeconds: 80 },
    };
    expect(tabIndicatorFor(unlabelled, 0, 'drain')).toEqual(
      tabIndicatorFor(running(50_000), 0, 'drain'),
    );
  });
});

describe('tabIconFile', () => {
  it('(2) names all eleven icons', () => {
    const icons: TabIcon[] = ['idle', 'alert', 0, 1, 2, 3, 4, 5, 6, 7, 8];
    expect(icons.map(tabIconFile)).toEqual([
      'favicon.svg',
      'favicon-alert.svg',
      ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => `favicon-progress-${n}.svg`),
    ]);
  });
});

function setup(initialDirection: ProgressDirection = 'drain') {
  const clock = new FakeClock(0);
  const scheduler = new ManualScheduler(clock);
  const visibility = new FakeVisibility();
  let state: TimerState = { status: 'idle' };
  const listeners = new Set<() => void>();
  const unsubscribe = vi.fn();
  const timer = {
    getSnapshot: () =>
      ({ timers: state.status === 'idle' ? [] : [{ id: 'only', state }] }) as unknown as ReturnType<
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
  let progressDirection = initialDirection;
  let rotation = 0;
  const settingsListeners = new Set<() => void>();
  const settings = {
    getSnapshot: () =>
      ({ progressDirection, rotation }) as unknown as ReturnType<
        Parameters<typeof startTabIndicator>[0]['settings']['getSnapshot']
      >,
    subscribe: (l: () => void) => {
      settingsListeners.add(l);
      return () => settingsListeners.delete(l);
    },
  };
  const setSettings = (next: { progressDirection?: ProgressDirection; rotation?: number }) => {
    progressDirection = next.progressDirection ?? progressDirection;
    rotation = next.rotation ?? rotation;
    for (const l of [...settingsListeners]) l();
  };
  const port = { setIcon: vi.fn(), setBadge: vi.fn() };
  const stop = startTabIndicator({ timer, settings, clock, scheduler, visibility, port });
  const set = (next: TimerState) => {
    state = next;
    for (const l of [...listeners]) l();
  };
  const notify = () => {
    for (const l of [...listeners]) l();
  };
  return {
    clock,
    scheduler,
    visibility,
    port,
    stop,
    set,
    notify,
    unsubscribe,
    listeners,
    setSettings,
    settingsListeners,
  };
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

  it("follows the direction setting: 'fill' starts at step 0 and a change redraws at once", () => {
    const s = setup('fill');
    s.set(running(SEG));
    expect(s.port.setIcon).toHaveBeenLastCalledWith('favicon-progress-0.svg');
    s.clock.advance(20_000);
    s.setSettings({ progressDirection: 'drain' });
    expect(s.port.setIcon).toHaveBeenLastCalledWith('favicon-progress-6.svg');
    s.port.setIcon.mockClear();
    s.port.setBadge.mockClear();
    const pending = s.scheduler.pendingCount;
    s.setSettings({ rotation: 5 });
    expect(s.port.setIcon).not.toHaveBeenCalled();
    expect(s.port.setBadge).not.toHaveBeenCalled();
    expect(s.scheduler.pendingCount).toBe(pending);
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
    expect(s.settingsListeners.size).toBe(0);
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
    expect(() =>
      createTabIndicatorPort({ doc: makeDoc(false), nav: {}, base: '/b/' }).setIcon('x.svg'),
    ).not.toThrow();
    expect(document.querySelector('link')).toBeNull();
    const throwing = {
      querySelector: () => {
        throw new Error('boom');
      },
    };
    expect(() =>
      createTabIndicatorPort({ doc: throwing, nav: {}, base: '/' }).setIcon('x.svg'),
    ).not.toThrow();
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

describe('startTabIndicator with several timers (B16g)', () => {
  type Item = { id: string; state: TimerState };
  function several(initial: Item[]) {
    let timers = initial;
    const listeners = new Set<() => void>();
    const timer = {
      getSnapshot: () =>
        ({ timers }) as unknown as ReturnType<
          Parameters<typeof startTabIndicator>[0]['timer']['getSnapshot']
        >,
      subscribe: (l: () => void) => {
        listeners.add(l);
        return () => listeners.delete(l);
      },
    };
    const settings = {
      getSnapshot: () =>
        ({ progressDirection: 'drain' }) as unknown as ReturnType<
          Parameters<typeof startTabIndicator>[0]['settings']['getSnapshot']
        >,
      subscribe: () => () => undefined,
    };
    const port = { setIcon: vi.fn(), setBadge: vi.fn() };
    const clock = new FakeClock(0);
    startTabIndicator({
      timer,
      settings,
      clock,
      scheduler: new ManualScheduler(clock),
      visibility: new FakeVisibility(),
      port,
    });
    const set = (next: Item[]) => {
      timers = next;
      for (const l of [...listeners]) l();
    };
    return { port, set };
  }
  const tea = (endsAtMs: number): Item => ({ id: 'tea', state: running(endsAtMs) });
  const rice = (endsAtMs: number): Item => ({
    id: 'rice',
    state: { status: 'running', timer: spec, endsAtMs, segmentMs: 40_000 },
  });

  it('(4) follows the timer that ends next, and switches when it stops', () => {
    const s = several([tea(80_000), rice(20_000)]);
    // rice ends first: 20 s of 40 s is 4 eighths, 1 minute.
    expect(s.port.setIcon).toHaveBeenLastCalledWith('favicon-progress-4.svg');
    expect(s.port.setBadge).toHaveBeenLastCalledWith(1);
    s.set([tea(80_000)]);
    expect(s.port.setIcon).toHaveBeenLastCalledWith('favicon-progress-8.svg');
    expect(s.port.setBadge).toHaveBeenLastCalledWith(2);
  });

  it('(4) shows the alert while either rings, even when the other ends sooner', () => {
    const s = several([rice(20_000), tea(80_000)]);
    s.set([rice(20_000), { id: 'tea', state: ringing }]);
    expect(s.port.setIcon).toHaveBeenLastCalledWith('favicon-alert.svg');
    expect(s.port.setBadge).toHaveBeenLastCalledWith('flag');
  });

  it('(4) positive control: a display tick with the same lead calls nothing', () => {
    const a = tea(80_000);
    const b = rice(20_000);
    const s = several([a, b]);
    expect(s.port.setIcon).toHaveBeenCalled();
    s.port.setIcon.mockClear();
    s.port.setBadge.mockClear();
    s.set([{ ...a }, { ...b }]);
    expect(s.port.setIcon).not.toHaveBeenCalled();
    expect(s.port.setBadge).not.toHaveBeenCalled();
  });
});
