import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TimerSpec, TimerState } from '../domain/timerMachine';
import { createAppStorage } from '../storage/appStorage';
import { activeKey } from '../storage/keys';
import { FakeClock } from '../test/fakes/fakeClock';
import { FakeBackend, FakeStorageEvents } from '../test/fakes/fakeStorage';
import { FakeVisibility } from '../test/fakes/fakeVisibility';
import { ManualScheduler } from '../test/fakes/manualScheduler';
import { createTimerController } from './timerController';

const SPEC: TimerSpec = { label: 'Tea', durationSeconds: 10 };
const T0 = 10_000_000;

function setup(initial?: TimerState) {
  const clock = new FakeClock(T0);
  const scheduler = new ManualScheduler(clock);
  const visibility = new FakeVisibility();
  const backend = new FakeBackend();
  const events = new FakeStorageEvents();
  const storage = createAppStorage({ getBackend: () => backend, events });
  if (initial !== undefined) storage.write(activeKey, initial);
  const writeSpy = vi.spyOn(storage, 'write');
  const removeSpy = vi.spyOn(storage, 'remove');
  const onRingStart = vi.fn();
  const onRingStop = vi.fn();
  const controller = createTimerController({
    clock,
    scheduler,
    visibility,
    storage,
    onRingStart,
    onRingStop,
  });
  return {
    clock,
    scheduler,
    visibility,
    backend,
    events,
    storage,
    writeSpy,
    removeSpy,
    onRingStart,
    onRingStop,
    controller,
  };
}

const stored = (b: FakeBackend) => b.data.get('chronograph.active');

describe('createTimerController', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it('boots idle with no timers and no storage calls', () => {
    expect(t.controller.getSnapshot()).toEqual({
      state: { status: 'idle' },
      remainingMs: 0,
      progress: 0,
      missed: null,
    });
    expect(t.scheduler.pendingCount).toBe(0);
    expect(t.writeSpy).not.toHaveBeenCalled();
    expect(t.removeSpy).not.toHaveBeenCalled();
  });

  it('starts, persists, ticks each second and rings at the deadline', () => {
    const listener = vi.fn();
    t.controller.subscribe(listener);
    t.controller.start(SPEC);
    expect(t.controller.getSnapshot().remainingMs).toBe(10_000);
    expect(t.writeSpy).toHaveBeenCalledTimes(1);
    expect(stored(t.backend)).toBeDefined();
    expect(t.scheduler.pendingCount).toBe(2);
    listener.mockClear();
    t.scheduler.advance(1000);
    expect(t.controller.getSnapshot().remainingMs).toBe(9000);
    expect(listener).toHaveBeenCalledTimes(1);
    t.scheduler.advance(9000);
    const snap = t.controller.getSnapshot();
    expect(snap.state).toMatchObject({ status: 'ringing', endedAtMs: T0 + 10_000 });
    expect(snap.progress).toBe(1);
    expect(t.onRingStart).toHaveBeenCalledWith(SPEC, T0 + 10_000);
    expect(t.scheduler.pendingCount).toBe(0);
    expect(t.writeSpy).toHaveBeenLastCalledWith(activeKey, snap.state);
  });

  it('keeps the same snapshot when the displayed second did not change', () => {
    t.controller.start(SPEC);
    const before = t.controller.getSnapshot();
    t.clock.advance(100);
    t.visibility.wake();
    expect(t.controller.getSnapshot()).toBe(before);
  });

  it('aligns the display tick to the next whole second', () => {
    t.controller.start(SPEC);
    t.clock.advance(400);
    t.visibility.wake();
    t.scheduler.advance(600);
    expect(t.controller.getSnapshot().remainingMs).toBe(9000);
    t.scheduler.advance(9000);
    expect(t.controller.getSnapshot().state.status).toBe('ringing');
  });

  it('pause, resume, togglePause and reset', () => {
    t.controller.start(SPEC);
    t.scheduler.advance(3000);
    t.controller.togglePause();
    expect(t.controller.getSnapshot().state).toMatchObject({ status: 'paused', remainingMs: 7000 });
    expect(t.scheduler.pendingCount).toBe(0);
    t.scheduler.advance(5000);
    t.controller.togglePause();
    expect(t.controller.getSnapshot().state).toMatchObject({
      status: 'running',
      endsAtMs: T0 + 8000 + 7000,
    });
    t.controller.pause();
    t.controller.resume();
    t.controller.reset();
    expect(t.controller.getSnapshot().state).toMatchObject({
      status: 'paused',
      remainingMs: 10_000,
    });
    expect(t.controller.getSnapshot().remainingMs).toBe(10_000);
  });

  it('idle removes the key and never writes idle', () => {
    t.controller.start(SPEC);
    t.controller.stop();
    expect(t.controller.getSnapshot().state).toEqual({ status: 'idle' });
    expect(stored(t.backend)).toBeUndefined();
    expect(t.removeSpy).toHaveBeenCalledWith(activeKey);
    expect(t.writeSpy.mock.calls.every(([, v]) => (v as TimerState).status !== 'idle')).toBe(true);
    expect(t.scheduler.pendingCount).toBe(0);
  });

  it('ignored events do not persist or notify', () => {
    const listener = vi.fn();
    t.controller.subscribe(listener);
    t.controller.pause();
    t.controller.togglePause();
    t.controller.addMinute();
    t.controller.stop();
    expect(listener).not.toHaveBeenCalled();
    expect(t.writeSpy).not.toHaveBeenCalled();
    expect(t.removeSpy).not.toHaveBeenCalled();
  });

  it('calls ring callbacks on entering and leaving ringing', () => {
    t.controller.start(SPEC);
    t.scheduler.advance(10_000);
    t.controller.addMinute();
    expect(t.onRingStop).toHaveBeenCalledTimes(1);
    expect(t.controller.getSnapshot().state).toMatchObject({
      status: 'running',
      segmentMs: 60_000,
    });
    t.scheduler.advance(60_000);
    expect(t.onRingStart).toHaveBeenCalledTimes(2);
    t.controller.stop();
    expect(t.onRingStop).toHaveBeenCalledTimes(2);
    t.controller.start(SPEC);
    t.scheduler.advance(10_000);
    t.controller.start(SPEC);
    expect(t.onRingStop).toHaveBeenCalledTimes(3);
  });

  it('skips the display tick while hidden, and wake catches up', () => {
    t.visibility.setVisible(false);
    t.controller.start(SPEC);
    expect(t.scheduler.pendingCount).toBe(1);
    t.clock.advance(4000);
    t.visibility.wake();
    expect(t.controller.getSnapshot().remainingMs).toBe(6000);
    expect(t.scheduler.pendingCount).toBe(2);
    t.visibility.setVisible(false);
    t.clock.advance(20_000);
    t.visibility.wake();
    expect(t.controller.getSnapshot().state.status).toBe('ringing');
  });

  it('deadline timeout still rings while hidden', () => {
    t.visibility.setVisible(false);
    t.controller.start(SPEC);
    t.scheduler.advance(10_000);
    expect(t.controller.getSnapshot().state.status).toBe('ringing');
  });

  it('restores a running timer without writing', () => {
    const r = setup({ status: 'running', timer: SPEC, endsAtMs: T0 + 5000, segmentMs: 10_000 });
    expect(r.controller.getSnapshot().remainingMs).toBe(5000);
    expect(r.scheduler.pendingCount).toBe(2);
    expect(r.writeSpy).not.toHaveBeenCalled();
    expect(r.onRingStart).not.toHaveBeenCalled();
  });

  it('restores a paused timer without timers', () => {
    const r = setup({ status: 'paused', timer: SPEC, remainingMs: 4000, segmentMs: 10_000 });
    expect(r.controller.getSnapshot().remainingMs).toBe(4000);
    expect(r.scheduler.pendingCount).toBe(0);
  });

  it('restores an expired timer inside the ring window as ringing and persists it', () => {
    const r = setup({ status: 'running', timer: SPEC, endsAtMs: T0 - 5000, segmentMs: 10_000 });
    expect(r.controller.getSnapshot().state).toEqual({
      status: 'ringing',
      timer: SPEC,
      endedAtMs: T0 - 5000,
    });
    expect(r.onRingStart).toHaveBeenCalledWith(SPEC, T0 - 5000);
    expect(r.storage.read(activeKey).status).toBe('ringing');
  });

  it('restores a long-expired timer as missed, removes the key, and dismisses it', () => {
    const r = setup({
      status: 'running',
      timer: SPEC,
      endsAtMs: T0 - 4_000_000,
      segmentMs: 10_000,
    });
    expect(r.controller.getSnapshot().missed).toEqual({ timer: SPEC, endedAtMs: T0 - 4_000_000 });
    expect(r.controller.getSnapshot().state.status).toBe('idle');
    expect(stored(r.backend)).toBeUndefined();
    const listener = vi.fn();
    r.controller.subscribe(listener);
    r.controller.dismissMissed();
    expect(r.controller.getSnapshot().missed).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('starting a timer clears a missed notice', () => {
    const r = setup({
      status: 'running',
      timer: SPEC,
      endsAtMs: T0 - 4_000_000,
      segmentMs: 10_000,
    });
    r.controller.start(SPEC);
    expect(r.controller.getSnapshot().missed).toBeNull();
  });

  it('adopts another tab without writing back', () => {
    const other: TimerState = {
      status: 'running',
      timer: SPEC,
      endsAtMs: T0 + 7000,
      segmentMs: 10_000,
    };
    t.events.emit('chronograph.active', JSON.stringify(activeKey.encode(other)));
    expect(t.controller.getSnapshot().state).toEqual(other);
    expect(t.writeSpy).not.toHaveBeenCalled();
    expect(t.removeSpy).not.toHaveBeenCalled();
    expect(t.scheduler.pendingCount).toBe(2);
    t.events.emit('chronograph.active', null);
    expect(t.controller.getSnapshot().state.status).toBe('idle');
    expect(t.removeSpy).not.toHaveBeenCalled();
    expect(t.scheduler.pendingCount).toBe(0);
  });

  it('rings here when another tab hands over an expired timer', () => {
    const other: TimerState = {
      status: 'running',
      timer: SPEC,
      endsAtMs: T0 - 1000,
      segmentMs: 10_000,
    };
    t.events.emit('chronograph.active', JSON.stringify(activeKey.encode(other)));
    expect(t.onRingStart).toHaveBeenCalledWith(SPEC, T0 - 1000);
    expect(t.writeSpy).not.toHaveBeenCalled();
  });

  it('dispose stops timers, wake and external changes', () => {
    t.controller.start(SPEC);
    const listener = vi.fn();
    t.controller.subscribe(listener);
    t.controller.dispose();
    expect(t.scheduler.pendingCount).toBe(0);
    t.visibility.wake();
    t.events.emit('chronograph.active', null);
    expect(t.controller.getSnapshot().state.status).toBe('running');
    expect(listener).not.toHaveBeenCalled();
    t.controller.dispose();
  });

  it('unsubscribe stops notifications', () => {
    const listener = vi.fn();
    const off = t.controller.subscribe(listener);
    off();
    t.controller.start(SPEC);
    expect(listener).not.toHaveBeenCalled();
  });

  it('a display tick never touches the deadline handle', () => {
    const setSpy = vi.spyOn(t.scheduler, 'setTimeout');
    const clearSpy = vi.spyOn(t.scheduler, 'clearTimeout');
    t.controller.start(SPEC);
    const deadlineHandle = setSpy.mock.results[0]?.value as number;
    setSpy.mockClear();
    clearSpy.mockClear();
    t.scheduler.advance(3000);
    expect(setSpy).toHaveBeenCalledTimes(3);
    expect(clearSpy).not.toHaveBeenCalled();
    expect(setSpy.mock.results.every((r) => r.value !== deadlineHandle)).toBe(true);
  });

  it('clamps a huge deadline, does not spin, and rings at the right time', () => {
    const huge = 5_000_000_000;
    const r = setup();
    const setSpy = vi.spyOn(r.scheduler, 'setTimeout');
    r.visibility.setVisible(false);
    r.controller.start({ label: null, durationSeconds: huge / 1000 });
    setSpy.mockClear();
    r.scheduler.advance(huge - 1);
    expect(r.controller.getSnapshot().state.status).toBe('running');
    expect(setSpy.mock.calls.length).toBeLessThanOrEqual(3);
    r.scheduler.advance(1);
    expect(r.controller.getSnapshot().state.status).toBe('ringing');
  });

  it('a throwing alarm does not stop persistence or re-arming', () => {
    t.onRingStart.mockImplementation(() => {
      throw new Error('boom');
    });
    t.onRingStop.mockImplementation(() => {
      throw new Error('boom');
    });
    t.controller.start(SPEC);
    t.scheduler.advance(10_000);
    expect(t.storage.read(activeKey).status).toBe('ringing');
    t.controller.addMinute();
    expect(t.controller.getSnapshot().state.status).toBe('running');
    expect(t.storage.read(activeKey).status).toBe('running');
    expect(t.scheduler.pendingCount).toBe(2);
  });

  it('a throwing alarm at boot does not break restore', () => {
    const clock = new FakeClock(T0);
    const backend = new FakeBackend();
    const storage = createAppStorage({
      getBackend: () => backend,
      events: new FakeStorageEvents(),
    });
    storage.write(activeKey, {
      status: 'running',
      timer: SPEC,
      endsAtMs: T0 - 1,
      segmentMs: 10_000,
    });
    const c = createTimerController({
      clock,
      scheduler: new ManualScheduler(clock),
      visibility: new FakeVisibility(),
      storage,
      onRingStart: () => {
        throw new Error('boom');
      },
      onRingStop: vi.fn(),
    });
    expect(c.getSnapshot().state.status).toBe('ringing');
  });
});

describe('running-timer clock bound (T2)', () => {
  const SEG = 240_000;
  const BIG = 8.64e15;
  const SPEC240: TimerSpec = { label: 'Tea', durationSeconds: 240 };
  const running = (endsAtMs: number): TimerState => ({
    status: 'running',
    timer: SPEC240,
    endsAtMs,
    segmentMs: SEG,
  });
  const delays = (spy: { mock: { calls: unknown[][] } }): number[] =>
    spy.mock.calls.map((c) => c[1] as number);

  it('boot with a far-future endsAt: delay 240 000, persisted rebased, rings once', () => {
    const spy = vi.spyOn(ManualScheduler.prototype, 'setTimeout');
    try {
      const r = setup(running(BIG));
      expect(delays(spy)[0]).toBe(SEG);
      expect(r.controller.getSnapshot().state).toEqual(running(T0 + SEG));
      const raw = JSON.parse(stored(r.backend) as string) as { value: { endsAtMs: number } };
      expect(JSON.stringify(raw)).toContain(String(T0 + SEG));
      r.scheduler.advance(SEG);
      expect(r.onRingStart).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('adoption of a far-future endsAt: delay 240 000, no write by the adoption', () => {
    const t2 = setup();
    const spy = vi.spyOn(t2.scheduler, 'setTimeout');
    t2.events.emit('chronograph.active', JSON.stringify(activeKey.encode(running(BIG))));
    expect(delays(spy)[0]).toBe(SEG);
    expect(t2.controller.getSnapshot().state).toEqual(running(T0 + SEG));
    expect(t2.writeSpy).not.toHaveBeenCalled();
  });

  it('clock set back 1 h then a wake: rebased, persisted, rings 240 000 ms later', () => {
    const t2 = setup();
    t2.controller.start(SPEC240);
    t2.scheduler.advance(60_000);
    t2.clock.advance(-3_600_000);
    const now = t2.clock.now();
    t2.writeSpy.mockClear();
    t2.visibility.wake();
    expect(t2.controller.getSnapshot().state).toEqual(running(now + SEG));
    expect(t2.writeSpy).toHaveBeenCalledTimes(1);
    expect(stored(t2.backend)).toContain(String(now + SEG));
    t2.scheduler.advance(SEG - 1);
    expect(t2.onRingStart).not.toHaveBeenCalled();
    t2.scheduler.advance(1);
    expect(t2.onRingStart).toHaveBeenCalledTimes(1);
  });

  it('clock set back 500 ms inside tolerance: no rebase, early deadline re-arms for the remainder', () => {
    const clock = new FakeClock(T0);
    const pending: { cb: () => void; ms: number }[] = [];
    const scheduler = {
      setTimeout: (cb: () => void, ms: number): number => pending.push({ cb, ms }),
      clearTimeout: vi.fn(),
    };
    const backend = new FakeBackend();
    const storage = createAppStorage({ getBackend: () => backend, events: new FakeStorageEvents() });
    const onRingStart = vi.fn();
    const c = createTimerController({
      clock,
      scheduler,
      visibility: new FakeVisibility(),
      storage,
      onRingStart,
      onRingStop: vi.fn(),
    });
    c.start(SPEC240);
    const started = c.getSnapshot().state;
    const deadline = pending.find((p) => p.ms === SEG);
    expect(deadline).toBeDefined();
    clock.set(T0 + SEG - 500);
    const before = pending.length;
    deadline?.cb();
    expect(c.getSnapshot().state).toBe(started);
    expect(pending.slice(before).map((p) => p.ms)).toContain(500);
    expect(onRingStart).not.toHaveBeenCalled();
  });
});
