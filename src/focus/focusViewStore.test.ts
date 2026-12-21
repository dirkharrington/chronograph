import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '../test/fakes/fakeClock';
import { createFakeFullscreen } from '../test/fakes/fullscreen';
import { createFocusViewStore, FOCUS_VIEW_ESC_GRACE_MS } from './focusViewStore';

function setup(available = true) {
  const fs = createFakeFullscreen(available);
  const clock = new FakeClock(5000);
  const store = createFocusViewStore({ fullscreen: fs, clock });
  const listener = vi.fn();
  store.subscribe(listener);
  return { fs, clock, store, listener };
}

describe('createFocusViewStore', () => {
  it('starts off', () => {
    const { store } = setup();
    expect(store.getSnapshot()).toEqual({ on: false, fullscreen: false });
    expect(store.keysInFocusView()).toBe(false);
  });

  it('enter() is on at once, requests once, and turns fullscreen on when granted', async () => {
    const { fs, store, listener } = setup();
    expect(store.enter()).toBe(true);
    expect(store.getSnapshot()).toEqual({ on: true, fullscreen: false });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(fs.requests).toBe(1);
    await fs.settle(true);
    expect(store.getSnapshot()).toEqual({ on: true, fullscreen: true });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('does not request when fullscreen is unavailable', () => {
    const { fs, store } = setup(false);
    expect(store.enter()).toBe(true);
    expect(fs.requests).toBe(0);
    expect(store.getSnapshot()).toEqual({ on: true, fullscreen: false });
  });

  it('stays CSS-only when the request is refused, and never exits', async () => {
    const { fs, store, listener } = setup();
    store.enter();
    await fs.settle(false);
    expect(store.getSnapshot()).toEqual({ on: true, fullscreen: false });
    expect(listener).toHaveBeenCalledTimes(1);
    store.leave();
    expect(fs.exits).toBe(0);
  });

  it('a second enter() does nothing and keeps the snapshot reference', () => {
    const { fs, store } = setup();
    store.enter();
    const snap = store.getSnapshot();
    expect(store.enter()).toBe(false);
    expect(fs.requests).toBe(1);
    expect(store.getSnapshot()).toBe(snap);
  });

  it('leave() while owning exits once; a second leave() does nothing', async () => {
    const { fs, store } = setup();
    store.enter();
    await fs.settle(true);
    expect(store.leave()).toBe(true);
    expect(store.getSnapshot()).toEqual({ on: false, fullscreen: false });
    expect(fs.exits).toBe(1);
    expect(store.leave()).toBe(false);
    expect(fs.exits).toBe(1);
  });

  it('leave() before the request settles exits when it is granted, and not when refused', async () => {
    const a = setup();
    a.store.enter();
    a.store.leave();
    expect(a.fs.exits).toBe(0);
    await a.fs.settle(true);
    expect(a.fs.exits).toBe(1);
    expect(a.store.getSnapshot()).toEqual({ on: false, fullscreen: false });
    const b = setup();
    b.store.enter();
    b.store.leave();
    await b.fs.settle(false);
    expect(b.fs.exits).toBe(0);
  });

  it('never requests or exits a fullscreen it did not start', () => {
    const { fs, store } = setup();
    // The document already has a fullscreen element that this store did not request.
    fs.active = true;
    store.enter();
    expect(fs.requests).toBe(0);
    store.leave();
    expect(fs.exits).toBe(0);
  });

  it('a browser exit turns it off, starts the grace and calls no exit', async () => {
    const { fs, clock, store, listener } = setup();
    store.enter();
    await fs.settle(true);
    listener.mockClear();
    fs.active = false;
    fs.emitChange();
    expect(store.getSnapshot()).toEqual({ on: false, fullscreen: false });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(fs.exits).toBe(0);
    expect(store.keysInFocusView()).toBe(true);
    clock.advance(FOCUS_VIEW_ESC_GRACE_MS - 1);
    expect(store.keysInFocusView()).toBe(true);
    clock.advance(1);
    expect(store.keysInFocusView()).toBe(false);
  });

  it('a clock step back after an exit ends the grace instead of extending it', async () => {
    const { fs, clock, store } = setup();
    store.enter();
    await fs.settle(true);
    fs.active = false;
    fs.emitChange();
    expect(store.keysInFocusView()).toBe(true);
    clock.advance(-60_000);
    expect(store.keysInFocusView()).toBe(false);
  });

  it('leave() starts no grace, and entering again clears one', async () => {
    const { fs, store } = setup();
    store.enter();
    await fs.settle(true);
    store.leave();
    expect(store.keysInFocusView()).toBe(false);
    store.enter();
    await fs.settle(true);
    fs.active = false;
    fs.emitChange();
    expect(store.keysInFocusView()).toBe(true);
    store.enter();
    store.leave();
    expect(store.keysInFocusView()).toBe(false);
  });

  it('ignores changes while not owning or while still fullscreen', async () => {
    const { fs, store } = setup();
    store.enter();
    const snap = store.getSnapshot();
    fs.emitChange();
    expect(store.getSnapshot()).toBe(snap);
    await fs.settle(true);
    const owned = store.getSnapshot();
    fs.emitChange();
    expect(store.getSnapshot()).toBe(owned);
  });

  it('unsubscribe stops notifications', () => {
    const { store } = setup(false);
    const other = vi.fn();
    const off = store.subscribe(other);
    off();
    store.enter();
    expect(other).not.toHaveBeenCalled();
  });
});
