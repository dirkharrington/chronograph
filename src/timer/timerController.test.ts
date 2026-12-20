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
      lateRing: null,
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

  // 100 ms in, the countdown still shows 10 s, so useSyncExternalStore must see the identical object (no re-render).
  it('keeps the same snapshot when the displayed second did not change', () => {
    t.controller.start(SPEC);
    const before = t.controller.getSnapshot();
    t.clock.advance(100);
    t.visibility.wake();
    expect(t.controller.getSnapshot()).toBe(before);
  });

  // After 400 ms the next tick is due in 600 ms, not 1000: the digit flips on the second boundary.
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

  // 5e9 ms is above the setTimeout maximum. Hidden, so no display ticks: each setTimeout call is a deadline re-arm.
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
    // A hand-rolled scheduler: ManualScheduler runs callbacks only as the clock advances, and this test needs the
    // deadline callback to fire while the clock is still 500 ms short of the end.
    const scheduler = {
      setTimeout: (cb: () => void, ms: number): number => pending.push({ cb, ms }),
      clearTimeout: vi.fn(),
    };
    const backend = new FakeBackend();
    const storage = createAppStorage({
      getBackend: () => backend,
      events: new FakeStorageEvents(),
    });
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

// The 60 000 ms boundary is strict: exactly a minute late is not late, one millisecond more is.
describe('createTimerController: lateRing (3.3)', () => {
  const RUN = (endsAtMs: number): TimerState => ({
    status: 'running',
    timer: SPEC,
    endsAtMs,
    segmentMs: 10_000,
  });
  const RING = (endedAtMs: number): TimerState => ({ status: 'ringing', timer: SPEC, endedAtMs });
  const emit = (r: ReturnType<typeof setup>, s: TimerState): void =>
    r.events.emit('chronograph.active', JSON.stringify(activeKey.encode(s)));

  it('is null on an on-time live ring from the deadline', () => {
    const r = setup();
    r.controller.start(SPEC);
    r.scheduler.advance(10_000);
    expect(r.controller.getSnapshot().state.status).toBe('ringing');
    expect(r.controller.getSnapshot().lateRing).toBeNull();
    expect(r.onRingStart).toHaveBeenCalledTimes(1);
  });

  it('is set in the first ringing snapshot after a sleep over 60 s, null at exactly 60 s', () => {
    for (const [extra, late] of [
      [60_001, true],
      [60_000, false],
    ] as const) {
      const r = setup();
      r.controller.start(SPEC);
      r.visibility.setVisible(false);
      r.clock.set(T0 + 10_000 + extra);
      const seen: unknown[] = [];
      r.controller.subscribe(() => seen.push(r.controller.getSnapshot()));
      r.visibility.wake();
      const first = seen[0] as ReturnType<typeof r.controller.getSnapshot>;
      expect(first.state.status).toBe('ringing');
      expect(first.lateRing).toEqual(
        late ? { endedAtMs: T0 + 10_000, ringStartedAtMs: T0 + 10_000 + extra } : null,
      );
      expect(r.onRingStart).toHaveBeenCalledWith(SPEC, T0 + 10_000);
      expect(r.onRingStart).toHaveBeenCalledTimes(1);
      expect(JSON.stringify([...r.backend.data.values()])).not.toContain('lateRing');
    }
  });

  it('boots a stored running state: late at 61 s, null at 30 s', () => {
    expect(setup(RUN(T0 - 61_000)).controller.getSnapshot().lateRing).toEqual({
      endedAtMs: T0 - 61_000,
      ringStartedAtMs: T0,
    });
    const r = setup(RUN(T0 - 30_000));
    expect(r.controller.getSnapshot().state.status).toBe('ringing');
    expect(r.controller.getSnapshot().lateRing).toBeNull();
  });

  it('boots a stored ringing state: late when old, null when the end is in the future', () => {
    expect(setup(RING(T0 - 120_000)).controller.getSnapshot().lateRing).not.toBeNull();
    expect(setup(RING(T0 + 5000)).controller.getSnapshot().lateRing).toBeNull();
  });

  it('adopts a running state that ended 2 min ago as late without writing', () => {
    const r = setup();
    emit(r, RUN(T0 - 120_000));
    expect(r.controller.getSnapshot().lateRing).toEqual({
      endedAtMs: T0 - 120_000,
      ringStartedAtMs: T0,
    });
    expect(r.writeSpy).not.toHaveBeenCalled();
  });

  it('keeps the value for a ring with the same endedAtMs, replaces it for a different one', () => {
    const r = setup();
    r.controller.start(SPEC);
    r.scheduler.advance(10_000);
    const ended = T0 + 10_000;
    const before = r.controller.getSnapshot();
    emit(r, RING(ended));
    expect(r.controller.getSnapshot().lateRing).toBeNull();
    expect(r.controller.getSnapshot().lateRing).toBe(before.lateRing);
    r.clock.set(ended + 200_000);
    emit(r, RING(ended - 150_000));
    expect(r.controller.getSnapshot().lateRing).toEqual({
      endedAtMs: ended - 150_000,
      ringStartedAtMs: ended + 200_000,
    });
    const late = r.controller.getSnapshot().lateRing;
    emit(r, RING(ended - 150_000));
    expect(r.controller.getSnapshot().lateRing).toBe(late);
  });

  it('is null after stop, addMinute and start from a late ring', () => {
    const r = setup(RING(T0 - 120_000));
    r.controller.stop();
    expect(r.controller.getSnapshot().lateRing).toBeNull();
    for (const act of ['addMinute', 'start'] as const) {
      const q = setup(RING(T0 - 120_000));
      if (act === 'start') q.controller.start(SPEC);
      else q.controller.addMinute();
      expect(q.controller.getSnapshot().lateRing).toBeNull();
    }
    const q = setup(RING(T0 - 120_000));
    q.controller.addMinute();
    q.scheduler.advance(60_000);
    expect(q.controller.getSnapshot().state.status).toBe('ringing');
    expect(q.controller.getSnapshot().lateRing).toBeNull();
  });
});

describe('createTimerController: adjust (B1)', () => {
  const LONG: TimerSpec = { label: 'Tea', durationSeconds: 240 };
  const state = (endsAtMs: number): TimerState => ({
    status: 'running',
    timer: LONG,
    endsAtMs,
    segmentMs: 240_000,
  });

  it('running +60 000: returns true, writes once, re-arms the deadline 60 s later', () => {
    const t = setup();
    t.controller.start(LONG);
    t.writeSpy.mockClear();
    expect(t.controller.adjust(60_000)).toBe(true);
    expect(t.writeSpy).toHaveBeenCalledTimes(1);
    const raw = JSON.parse(stored(t.backend) ?? '{}') as {
      value: { endsAtMs: number; segmentMs: number };
    };
    expect(JSON.stringify(raw)).toContain(String(T0 + 300_000));
    expect(JSON.stringify(raw)).toContain('300000');
    t.scheduler.advance(240_000);
    expect(t.onRingStart).not.toHaveBeenCalled();
    t.scheduler.advance(60_000);
    expect(t.onRingStart).toHaveBeenCalledTimes(1);
  });

  it('positive control: without the adjust the ring fires at the old time', () => {
    const t = setup();
    t.controller.start(LONG);
    t.scheduler.advance(240_000);
    expect(t.onRingStart).toHaveBeenCalledTimes(1);
  });

  it('paused -60 000 returns true and stays paused', () => {
    const t = setup({ status: 'paused', timer: LONG, remainingMs: 120_000, segmentMs: 240_000 });
    expect(t.controller.adjust(-60_000)).toBe(true);
    expect(t.controller.getSnapshot().state).toEqual({
      status: 'paused',
      timer: LONG,
      remainingMs: 60_000,
      segmentMs: 180_000,
    });
    expect(t.controller.getSnapshot().remainingMs).toBe(60_000);
  });

  it('idle, ringing and an ignored delta return false and write nothing', () => {
    const idle = setup();
    expect(idle.controller.adjust(60_000)).toBe(false);
    const ringing = setup({ status: 'ringing', timer: LONG, endedAtMs: T0 });
    ringing.writeSpy.mockClear();
    expect(ringing.controller.adjust(60_000)).toBe(false);
    const run = setup();
    run.controller.start(LONG);
    run.writeSpy.mockClear();
    expect(run.controller.adjust(0)).toBe(false);
    expect(idle.writeSpy).not.toHaveBeenCalled();
    expect(ringing.writeSpy).not.toHaveBeenCalled();
    expect(run.writeSpy).not.toHaveBeenCalled();
    expect(run.controller.adjust(60_000)).toBe(true);
    expect(run.writeSpy).toHaveBeenCalledTimes(1);
  });

  it('another controller adopts the adjusted state without a rebase, and a boot restores it', () => {
    const a = setup();
    a.controller.start(LONG);
    a.controller.adjust(60_000);
    const adjusted = state(T0 + 300_000);
    const expected = { ...adjusted, segmentMs: 300_000 };
    expect(a.controller.getSnapshot().state).toEqual(expected);
    const b = setup();
    b.events.emit('chronograph.active', stored(a.backend) ?? null);
    expect(b.controller.getSnapshot().state).toEqual(expected);
    const c = setup(expected);
    expect(c.controller.getSnapshot().state).toEqual(expected);
  });
});

describe('createTimerController: clearLabel (B22)', () => {
  const LONG: TimerSpec = { label: 'tea', durationSeconds: 240 };

  it('running: true, label null, same deadline, one write, ring at the original time with label null', () => {
    const t = setup();
    t.controller.start(LONG);
    const before = t.controller.getSnapshot();
    t.writeSpy.mockClear();
    expect(t.controller.clearLabel()).toBe(true);
    const after = t.controller.getSnapshot();
    expect(after).not.toBe(before);
    expect(after.state).toEqual({
      status: 'running',
      timer: { label: null, durationSeconds: 240 },
      endsAtMs: T0 + 240_000,
      segmentMs: 240_000,
    });
    expect(t.writeSpy).toHaveBeenCalledTimes(1);
    expect(stored(t.backend)).toContain('"label":null');
    t.scheduler.advance(240_000);
    expect(t.onRingStart).toHaveBeenCalledTimes(1);
    expect(t.onRingStart).toHaveBeenCalledWith(
      { label: null, durationSeconds: 240 },
      expect.anything(),
    );
  });

  it('paused: true, still paused, same remainingMs', () => {
    const t = setup({ status: 'paused', timer: LONG, remainingMs: 100_000, segmentMs: 240_000 });
    expect(t.controller.clearLabel()).toBe(true);
    expect(t.controller.getSnapshot().state).toMatchObject({
      status: 'paused',
      remainingMs: 100_000,
    });
  });

  it('idle, ringing and unnamed return false and write nothing; a second clear is false', () => {
    const idle = setup();
    const ringing = setup({ status: 'ringing', timer: LONG, endedAtMs: T0 });
    const unnamed = setup();
    unnamed.controller.start({ label: null, durationSeconds: 60 });
    for (const x of [idle, ringing, unnamed]) x.writeSpy.mockClear();
    expect(idle.controller.clearLabel()).toBe(false);
    expect(ringing.controller.clearLabel()).toBe(false);
    expect(unnamed.controller.clearLabel()).toBe(false);
    for (const x of [idle, ringing, unnamed]) expect(x.writeSpy).not.toHaveBeenCalled();
    const named = setup();
    named.controller.start(LONG);
    named.writeSpy.mockClear();
    expect(named.controller.clearLabel()).toBe(true);
    expect(named.writeSpy).toHaveBeenCalledTimes(1);
    expect(named.controller.clearLabel()).toBe(false);
  });

  it('another controller adopts the cleared state, and a boot restores it', () => {
    const a = setup();
    a.controller.start(LONG);
    a.controller.clearLabel();
    const b = setup();
    b.events.emit('chronograph.active', stored(a.backend) ?? null);
    expect(b.controller.getSnapshot().state).toEqual(a.controller.getSnapshot().state);
    const c = setup(a.controller.getSnapshot().state);
    expect(c.controller.getSnapshot().state).toEqual(a.controller.getSnapshot().state);
  });
});
