import { describe, expect, it, vi } from 'vitest';
import { createFakeFullscreen } from '../test/fakes/fullscreen';
import { FakeVisibility } from '../test/fakes/fakeVisibility';
import { createFakeWakeLock } from '../test/fakes/wakeLock';
import { createFocusViewStore } from './focusViewStore';
import { startKeepAwake } from './keepAwake';

function setup(wakeResult = true) {
  const log: string[] = [];
  const fullscreen = createFakeFullscreen(true);
  // Records the fullscreen request in the same log as the wake lock calls, so the test can assert their order.
  const originalRequest = fullscreen.request.bind(fullscreen);
  fullscreen.request = () => {
    log.push('fullscreen.request');
    return originalRequest();
  };
  const wakeLock = createFakeWakeLock({ result: wakeResult, log });
  const visibility = new FakeVisibility();
  const focusView = createFocusViewStore({ fullscreen, clock: { now: () => 0 } });
  const stop = startKeepAwake({ focusView, wakeLock, visibility });
  return { log, fullscreen, wakeLock, visibility, focusView, stop };
}

describe('startKeepAwake', () => {
  it('(1) enter acquires once, leave releases once, a second leave does nothing', () => {
    const s = setup();
    s.focusView.enter();
    expect(s.wakeLock.acquire).toHaveBeenCalledTimes(1);
    s.focusView.leave();
    expect(s.wakeLock.release).toHaveBeenCalledTimes(1);
    s.focusView.leave();
    expect(s.wakeLock.release).toHaveBeenCalledTimes(1);
    expect(s.wakeLock.acquire).toHaveBeenCalledTimes(1);
  });

  it('(2) acquires before the fullscreen request', () => {
    const s = setup();
    s.focusView.enter();
    expect(s.log).toEqual(['wake.acquire', 'fullscreen.request']);
  });

  it('(3) a fullscreen grant with focus view unchanged calls nothing again', async () => {
    const s = setup();
    s.focusView.enter();
    await s.fullscreen.settle(true);
    expect(s.wakeLock.acquire).toHaveBeenCalledTimes(1);
    expect(s.wakeLock.release).not.toHaveBeenCalled();
  });

  it('(4) a browser fullscreen exit releases once', async () => {
    const s = setup();
    s.focusView.enter();
    await s.fullscreen.settle(true);
    s.fullscreen.active = false;
    s.fullscreen.emitChange();
    expect(s.focusView.getSnapshot().on).toBe(false);
    expect(s.wakeLock.release).toHaveBeenCalledTimes(1);
  });

  it('(5) wake acquires only when on, visible and not held', () => {
    const s = setup();
    s.visibility.wake();
    expect(s.wakeLock.acquire).not.toHaveBeenCalled();
    s.focusView.enter();
    s.wakeLock.held = false;
    s.visibility.wake();
    expect(s.wakeLock.acquire).toHaveBeenCalledTimes(2);
    s.wakeLock.held = true;
    s.visibility.wake();
    expect(s.wakeLock.acquire).toHaveBeenCalledTimes(2);
  });

  it('(5) a wake while the tab reports hidden acquires nothing', () => {
    const wakeLock = createFakeWakeLock();
    let wake = (): void => undefined;
    const focusView = createFocusViewStore({
      fullscreen: createFakeFullscreen(false),
      clock: { now: () => 0 },
    });
    startKeepAwake({
      focusView,
      wakeLock,
      visibility: {
        isVisible: () => false,
        onWake: (l) => {
          wake = l;
          return () => undefined;
        },
      },
    });
    focusView.enter();
    wakeLock.acquire.mockClear();
    wake();
    expect(wakeLock.acquire).not.toHaveBeenCalled();
  });

  it('(6) stop unsubscribes and releases', () => {
    const s = setup();
    s.stop();
    expect(s.wakeLock.release).toHaveBeenCalledTimes(1);
    expect(s.visibility.listenerCount).toBe(0);
    s.focusView.enter();
    s.visibility.wake();
    expect(s.wakeLock.acquire).not.toHaveBeenCalled();
  });

  it('(7) focus view already on at start acquires at once', () => {
    const fullscreen = createFakeFullscreen(false);
    const focusView = createFocusViewStore({ fullscreen, clock: { now: () => 0 } });
    focusView.enter();
    const wakeLock = createFakeWakeLock();
    startKeepAwake({ focusView, wakeLock, visibility: new FakeVisibility() });
    expect(wakeLock.acquire).toHaveBeenCalledTimes(1);
  });

  it('(8) a refused lock leaves focus view on and logs nothing', async () => {
    const spies = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
    const s = setup(false);
    s.focusView.enter();
    await Promise.resolve();
    expect(s.focusView.getSnapshot().on).toBe(true);
    spies.forEach((spy) => expect(spy).not.toHaveBeenCalled());
    spies.forEach((spy) => spy.mockRestore());
  });
});
