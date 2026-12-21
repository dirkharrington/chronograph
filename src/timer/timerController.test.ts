import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActiveTimerState, TimerSpec, TimerState } from '../domain/timerMachine';
import { legacyTimerId, type ActiveTimer, type TimerSet } from '../domain/timerSet';
import type { Clock } from '../platform/types';
import { createAppStorage, type AppStorage } from '../storage/appStorage';
import { activeKey, timersKey } from '../storage/keys';
import { FakeClock } from '../test/fakes/fakeClock';
import { createFakeUuids } from '../test/fakes/fakeIds';
import { FakeBackend, FakeStorageEvents } from '../test/fakes/fakeStorage';
import { FakeVisibility } from '../test/fakes/fakeVisibility';
import { ManualScheduler } from '../test/fakes/manualScheduler';
import {
  createTimerController,
  DUPLICATE_START_MS,
  START_GUARD_MS,
  type StartResult,
  type TimerController,
} from './timerController';

const SPEC: TimerSpec = { label: 'Tea', durationSeconds: 10 };
const T0 = 10_000_000;

const ID_X = '20000000-0000-4000-8000-0000000000aa';
const ID_Y = '20000000-0000-4000-8000-0000000000bb';

const running = (spec: TimerSpec, endsAtMs: number, segmentMs = spec.durationSeconds * 1000) =>
  ({ status: 'running', timer: spec, endsAtMs, segmentMs }) as const;
const item = (id: string, state: ActiveTimerState): ActiveTimer => ({ id, state });

interface SetupOptions {
  readonly initial?: TimerState;
  /** Written to chronograph.timers before the controller exists. */
  readonly timers?: TimerSet;
  readonly capacity?: 1 | 4;
  readonly backend?: FakeBackend;
  readonly clock?: FakeClock;
  readonly newId?: () => string;
  readonly idHead?: string;
}

function setup(options: SetupOptions = {}) {
  const clock = options.clock ?? new FakeClock(T0);
  const scheduler = new ManualScheduler(clock);
  const visibility = new FakeVisibility();
  const backend = options.backend ?? new FakeBackend();
  const events = new FakeStorageEvents();
  const storage = createAppStorage({ getBackend: () => backend, events });
  if (options.initial !== undefined) storage.write(activeKey, options.initial);
  if (options.timers !== undefined) storage.write(timersKey, options.timers);
  const writeSpy = vi.spyOn(storage, 'write');
  const removeSpy = vi.spyOn(storage, 'remove');
  const onRingingChange = vi.fn();
  const controller = createTimerController({
    clock,
    scheduler,
    visibility,
    storage,
    newId: options.newId ?? createFakeUuids(options.idHead),
    onRingingChange,
    capacity: options.capacity ?? 1,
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
    onRingingChange,
    controller,
  };
}

type Tab = ReturnType<typeof setup>;

/** Starts and returns the new timer's id; fails the test when the start did not add one. */
function startId(c: TimerController, spec: TimerSpec): string {
  const result = c.start(spec);
  if (result.status !== 'started') throw new Error(`start gave ${result.status}`);
  return result.id;
}

const storedTimers = (b: FakeBackend) => b.data.get('chronograph.timers');
const view = (c: TimerController, index = 0) => c.getSnapshot().timers[index]!;
const only = (c: TimerController) => {
  expect(c.getSnapshot().timers).toHaveLength(1);
  return view(c);
};

/** What another tab does: store a list and deliver the event. */
function otherTabWrites(t: Tab, set: TimerSet): void {
  if (set.length === 0) {
    t.backend.data.delete('chronograph.timers');
    t.events.emit('chronograph.timers', null);
    return;
  }
  const text = JSON.stringify(timersKey.encode(set));
  t.backend.data.set('chronograph.timers', text);
  t.events.emit('chronograph.timers', text);
}

function otherTabWritesActive(t: Tab, state: TimerState): void {
  const text = JSON.stringify(activeKey.encode(state));
  t.backend.data.set('chronograph.active', text);
  t.events.emit('chronograph.active', text);
}

describe('createTimerController', () => {
  let t: Tab;
  beforeEach(() => {
    t = setup();
  });

  it('boots with no timers and no storage calls', () => {
    expect(t.controller.getSnapshot()).toEqual({
      timers: [],
      missed: [],
      refusedStarts: 0,
      lastDropAtMs: null,
      newerVersionOwnsTimers: false,
    });
    expect(t.scheduler.pendingCount).toBe(0);
    expect(t.writeSpy).not.toHaveBeenCalled();
    expect(t.removeSpy).not.toHaveBeenCalled();
    expect(t.onRingingChange).not.toHaveBeenCalled();
  });

  it('starts, persists, ticks each second and rings at the deadline', () => {
    const listener = vi.fn();
    t.controller.subscribe(listener);
    const id = startId(t.controller, SPEC);
    expect(view(t.controller).remainingMs).toBe(10_000);
    expect(view(t.controller).id).toBe(id);
    expect(t.writeSpy).toHaveBeenCalledTimes(1);
    expect(storedTimers(t.backend)).toBeDefined();
    expect(t.scheduler.pendingCount).toBe(2);
    listener.mockClear();
    t.scheduler.advance(1000);
    expect(view(t.controller).remainingMs).toBe(9000);
    expect(listener).toHaveBeenCalledTimes(1);
    t.scheduler.advance(9000);
    const ringing = view(t.controller);
    expect(ringing.state).toMatchObject({ status: 'ringing', endedAtMs: T0 + 10_000 });
    expect(ringing.progress).toBe(1);
    expect(t.onRingingChange).toHaveBeenCalledTimes(1);
    expect(t.onRingingChange).toHaveBeenCalledWith([{ id, timer: SPEC }]);
    expect(t.scheduler.pendingCount).toBe(0);
    expect(t.writeSpy).toHaveBeenLastCalledWith(timersKey, [{ id, state: ringing.state }]);
  });

  // 100 ms in, the countdown still shows 10 s, so useSyncExternalStore must see the identical object (no re-render).
  it('keeps the same snapshot when the displayed second did not change', () => {
    t.controller.start(SPEC);
    const before = t.controller.getSnapshot();
    t.clock.advance(100);
    t.visibility.wake();
    expect(t.controller.getSnapshot()).toBe(before);
    expect(t.controller.getSnapshot().timers).toBe(before.timers);
  });

  // After 400 ms the next tick is due in 600 ms, not 1000: the digit flips on the second boundary.
  it('aligns the display tick to the next whole second', () => {
    t.controller.start(SPEC);
    t.clock.advance(400);
    t.visibility.wake();
    t.scheduler.advance(600);
    expect(view(t.controller).remainingMs).toBe(9000);
    t.scheduler.advance(9000);
    expect(view(t.controller).state.status).toBe('ringing');
  });

  it('pause, resume, togglePause and reset act on the timer with that id', () => {
    const id = startId(t.controller, SPEC);
    t.scheduler.advance(3000);
    t.controller.togglePause(id);
    expect(view(t.controller).state).toMatchObject({ status: 'paused', remainingMs: 7000 });
    expect(t.scheduler.pendingCount).toBe(0);
    t.scheduler.advance(5000);
    t.controller.togglePause(id);
    expect(view(t.controller).state).toMatchObject({
      status: 'running',
      endsAtMs: T0 + 8000 + 7000,
    });
    t.controller.pause(id);
    t.controller.resume(id);
    t.controller.reset(id);
    expect(view(t.controller).state).toMatchObject({ status: 'paused', remainingMs: 10_000 });
    expect(view(t.controller).remainingMs).toBe(10_000);
  });

  it('stop removes the timer and the key, and never writes an empty list', () => {
    const id = startId(t.controller, SPEC);
    t.controller.stop(id);
    expect(t.controller.getSnapshot().timers).toEqual([]);
    expect(storedTimers(t.backend)).toBeUndefined();
    expect(t.removeSpy).toHaveBeenCalledWith(timersKey);
    expect(t.writeSpy.mock.calls.every(([, v]) => (v as TimerSet).length > 0)).toBe(true);
    expect(t.scheduler.pendingCount).toBe(0);
  });

  it('ignored events (unknown id, wrong state) do not persist or notify', () => {
    const listener = vi.fn();
    t.controller.subscribe(listener);
    t.controller.pause(ID_X);
    t.controller.togglePause(ID_X);
    t.controller.addMinute(ID_X);
    t.controller.stop(ID_X);
    t.controller.stopRinging([ID_X]);
    t.controller.dismissMissed(ID_X);
    expect(listener).not.toHaveBeenCalled();
    expect(t.writeSpy).not.toHaveBeenCalled();
    expect(t.removeSpy).not.toHaveBeenCalled();
    // A paused timer ignores addMinute and a second pause; a running one ignores addMinute (positive control above).
    const id = startId(t.controller, SPEC);
    t.controller.togglePause(id);
    t.writeSpy.mockClear();
    t.controller.addMinute(id);
    t.controller.pause(id);
    expect(t.writeSpy).not.toHaveBeenCalled();
    t.controller.togglePause(id);
    expect(view(t.controller).state.status).toBe('running');
    t.scheduler.advance(10_000);
    t.writeSpy.mockClear();
    t.controller.togglePause(id); // ringing: neither paused nor resumed
    expect(view(t.controller).state.status).toBe('ringing');
    expect(t.writeSpy).not.toHaveBeenCalled();
  });

  it('actions compare ids lower-cased', () => {
    const id = startId(t.controller, SPEC);
    t.controller.pause(id.toUpperCase());
    expect(view(t.controller).state.status).toBe('paused');
  });

  it('calls onRingingChange on entering and leaving ringing', () => {
    const id = startId(t.controller, SPEC);
    t.scheduler.advance(10_000);
    t.controller.addMinute(id);
    expect(t.onRingingChange).toHaveBeenLastCalledWith([]);
    expect(t.onRingingChange).toHaveBeenCalledTimes(2);
    expect(view(t.controller).state).toMatchObject({ status: 'running', segmentMs: 60_000 });
    t.scheduler.advance(60_000);
    expect(t.onRingingChange).toHaveBeenCalledTimes(3);
    t.controller.stop(id);
    expect(t.onRingingChange).toHaveBeenCalledTimes(4);
    expect(t.onRingingChange).toHaveBeenLastCalledWith([]);
    // A start over a ringing timer ends the ring (capacity 1 replaces).
    t.controller.start(SPEC);
    t.scheduler.advance(10_000);
    t.controller.start(SPEC);
    expect(t.onRingingChange).toHaveBeenLastCalledWith([]);
  });

  it('skips the display tick while hidden, and wake catches up', () => {
    t.visibility.setVisible(false);
    t.controller.start(SPEC);
    expect(t.scheduler.pendingCount).toBe(1);
    t.clock.advance(4000);
    t.visibility.wake();
    expect(view(t.controller).remainingMs).toBe(6000);
    expect(t.scheduler.pendingCount).toBe(2);
    t.visibility.setVisible(false);
    t.clock.advance(20_000);
    t.visibility.wake();
    expect(view(t.controller).state.status).toBe('ringing');
  });

  it('deadline timeout still rings while hidden', () => {
    t.visibility.setVisible(false);
    t.controller.start(SPEC);
    t.scheduler.advance(10_000);
    expect(view(t.controller).state.status).toBe('ringing');
  });

  it('restores a stored running timer without writing', () => {
    const r = setup({ timers: [item(ID_X, running(SPEC, T0 + 5000))] });
    r.writeSpy.mockClear();
    const again = setup({ backend: r.backend, clock: r.clock });
    expect(only(again.controller).remainingMs).toBe(5000);
    expect(again.scheduler.pendingCount).toBe(2);
    expect(again.writeSpy).not.toHaveBeenCalled();
    expect(again.removeSpy).not.toHaveBeenCalled();
    expect(again.onRingingChange).not.toHaveBeenCalled();
  });

  it('restores a paused timer without timeouts', () => {
    const r = setup({
      timers: [item(ID_X, { status: 'paused', timer: SPEC, remainingMs: 4000, segmentMs: 10_000 })],
    });
    expect(only(r.controller).remainingMs).toBe(4000);
    expect(r.scheduler.pendingCount).toBe(0);
  });

  it('restores an expired timer inside the ring window as ringing and persists it', () => {
    const r = setup({ timers: [item(ID_X, running(SPEC, T0 - 5000))] });
    expect(only(r.controller).state).toEqual({
      status: 'ringing',
      timer: SPEC,
      endedAtMs: T0 - 5000,
    });
    expect(r.onRingingChange).toHaveBeenCalledWith([{ id: ID_X, timer: SPEC }]);
    expect(r.storage.read(timersKey)[0]!.state.status).toBe('ringing');
  });

  it('restores a long-expired timer as missed, removes the key, and dismisses it', () => {
    const r = setup({ timers: [item(ID_X, running(SPEC, T0 - 4_000_000))] });
    expect(r.controller.getSnapshot().missed).toEqual([
      { id: ID_X, timer: SPEC, endedAtMs: T0 - 4_000_000 },
    ]);
    expect(r.controller.getSnapshot().timers).toEqual([]);
    expect(storedTimers(r.backend)).toBeUndefined();
    const listener = vi.fn();
    r.controller.subscribe(listener);
    r.controller.dismissMissed(ID_X);
    expect(r.controller.getSnapshot().missed).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('starting a timer clears the missed notices', () => {
    const r = setup({ timers: [item(ID_X, running(SPEC, T0 - 4_000_000))] });
    expect(r.controller.getSnapshot().missed).toHaveLength(1);
    r.controller.start(SPEC);
    expect(r.controller.getSnapshot().missed).toEqual([]);
  });

  it('adopts the list another tab wrote without writing it back', () => {
    otherTabWrites(t, [item(ID_X, running(SPEC, T0 + 7000))]);
    expect(only(t.controller).state).toEqual(running(SPEC, T0 + 7000));
    expect(only(t.controller).id).toBe(ID_X);
    expect(t.writeSpy).not.toHaveBeenCalled();
    expect(t.removeSpy).not.toHaveBeenCalled();
    expect(t.scheduler.pendingCount).toBe(2);
    t.backend.data.delete('chronograph.timers');
    t.events.emit('chronograph.timers', null);
    expect(t.controller.getSnapshot().timers).toEqual([]);
    expect(t.removeSpy).not.toHaveBeenCalled();
    expect(t.scheduler.pendingCount).toBe(0);
  });

  it('rings here when another tab hands over an expired timer', () => {
    otherTabWrites(t, [item(ID_X, running(SPEC, T0 - 1000))]);
    expect(t.onRingingChange).toHaveBeenCalledWith([{ id: ID_X, timer: SPEC }]);
    expect(t.writeSpy).not.toHaveBeenCalled();
  });

  it('dispose stops timeouts, wake and external changes', () => {
    t.controller.start(SPEC);
    const listener = vi.fn();
    t.controller.subscribe(listener);
    t.controller.dispose();
    expect(t.scheduler.pendingCount).toBe(0);
    t.visibility.wake();
    t.events.emit('chronograph.timers', null);
    t.events.emit('chronograph.active', null);
    expect(t.controller.getSnapshot().timers).toHaveLength(1);
    expect(view(t.controller).state.status).toBe('running');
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

  // 5e9 ms is above the setTimeout maximum (only a tampered value gets there: the parser stops at 24 h, so the storage
  // here is a stub that keeps the list as it is). Hidden, so no display ticks: each setTimeout call is a deadline re-arm.
  it('clamps a huge deadline, does not spin, and rings at the right time', () => {
    const huge = 5_000_000_000;
    const mem = { timers: [] as TimerSet };
    const stub = {
      status: 'ok',
      read: (key: { key: string; fallback: unknown }) =>
        key.key === 'chronograph.timers' ? mem.timers : key.fallback,
      write: (key: { key: string }, value: TimerSet) => {
        if (key.key === 'chronograph.timers') mem.timers = value;
      },
      remove: (key: { key: string }) => {
        if (key.key === 'chronograph.timers') mem.timers = [];
      },
      forceRemove: () => undefined,
      ownedByNewer: () => false,
      onExternalChange: () => () => undefined,
      subscribeStatus: () => () => undefined,
    } as unknown as AppStorage;
    const clock = new FakeClock(T0);
    const scheduler = new ManualScheduler(clock);
    const visibility = new FakeVisibility();
    visibility.setVisible(false);
    const c = createTimerController({
      clock,
      scheduler,
      visibility,
      storage: stub,
      newId: createFakeUuids(),
      onRingingChange: vi.fn(),
    });
    const setSpy = vi.spyOn(scheduler, 'setTimeout');
    c.start({ label: null, durationSeconds: huge / 1000 });
    setSpy.mockClear();
    scheduler.advance(huge - 1);
    expect(view(c).state.status).toBe('running');
    expect(setSpy.mock.calls.length).toBeLessThanOrEqual(3);
    scheduler.advance(1);
    expect(view(c).state.status).toBe('ringing');
  });

  it('a throwing alarm does not stop persistence or re-arming', () => {
    t.onRingingChange.mockImplementation(() => {
      throw new Error('boom');
    });
    const id = startId(t.controller, SPEC);
    t.scheduler.advance(10_000);
    expect(t.storage.read(timersKey)[0]!.state.status).toBe('ringing');
    t.controller.addMinute(id);
    expect(view(t.controller).state.status).toBe('running');
    expect(t.storage.read(timersKey)[0]!.state.status).toBe('running');
    expect(t.scheduler.pendingCount).toBe(2);
  });

  it('a throwing alarm at boot does not break restore', () => {
    const clock = new FakeClock(T0);
    const backend = new FakeBackend();
    const storage = createAppStorage({
      getBackend: () => backend,
      events: new FakeStorageEvents(),
    });
    storage.write(timersKey, [item(ID_X, running(SPEC, T0 - 1))]);
    const c = createTimerController({
      clock,
      scheduler: new ManualScheduler(clock),
      visibility: new FakeVisibility(),
      storage,
      newId: createFakeUuids(),
      onRingingChange: () => {
        throw new Error('boom');
      },
    });
    expect(view(c).state.status).toBe('ringing');
  });
});

describe('running-timer clock bound (T2)', () => {
  const SEG = 240_000;
  const BIG = 8.64e15;
  const SPEC240: TimerSpec = { label: 'Tea', durationSeconds: 240 };
  const delays = (spy: { mock: { calls: unknown[][] } }): number[] =>
    spy.mock.calls.map((c) => c[1] as number);

  it('boot with a far-future endsAt: delay 240 000, persisted rebased, rings once', () => {
    const spy = vi.spyOn(ManualScheduler.prototype, 'setTimeout');
    try {
      const r = setup({ timers: [item(ID_X, running(SPEC240, BIG))] });
      expect(delays(spy)[0]).toBe(SEG);
      expect(only(r.controller).state).toEqual(running(SPEC240, T0 + SEG));
      expect(storedTimers(r.backend)).toContain(String(T0 + SEG));
      r.scheduler.advance(SEG);
      expect(r.onRingingChange).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('adoption of a far-future endsAt: delay 240 000, no write by the adoption', () => {
    const t2 = setup();
    const spy = vi.spyOn(t2.scheduler, 'setTimeout');
    otherTabWrites(t2, [item(ID_X, running(SPEC240, BIG))]);
    expect(delays(spy)[0]).toBe(SEG);
    expect(only(t2.controller).state).toEqual(running(SPEC240, T0 + SEG));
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
    expect(only(t2.controller).state).toEqual(running(SPEC240, now + SEG));
    expect(t2.writeSpy).toHaveBeenCalledTimes(1);
    expect(storedTimers(t2.backend)).toContain(String(now + SEG));
    t2.scheduler.advance(SEG - 1);
    expect(t2.onRingingChange).not.toHaveBeenCalled();
    t2.scheduler.advance(1);
    expect(t2.onRingingChange).toHaveBeenCalledTimes(1);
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
    const storage = createAppStorage({
      getBackend: () => new FakeBackend(),
      events: new FakeStorageEvents(),
    });
    const onRingingChange = vi.fn();
    const c = createTimerController({
      clock,
      scheduler,
      visibility: new FakeVisibility(),
      storage,
      newId: createFakeUuids(),
      onRingingChange,
    });
    c.start(SPEC240);
    const started = view(c).state;
    const deadline = pending.find((p) => p.ms === SEG);
    expect(deadline).toBeDefined();
    clock.set(T0 + SEG - 500);
    const before = pending.length;
    deadline?.cb();
    expect(view(c).state).toBe(started);
    expect(pending.slice(before).map((p) => p.ms)).toContain(500);
    expect(onRingingChange).not.toHaveBeenCalled();
  });
});

// The 60 000 ms boundary is strict: exactly a minute late is not late, one millisecond more is.
describe('createTimerController: lateRing (3.3)', () => {
  const RUN = (endsAtMs: number) => running(SPEC, endsAtMs);
  const RING = (endedAtMs: number): ActiveTimerState => ({
    status: 'ringing',
    timer: SPEC,
    endedAtMs,
  });
  const seeded = (state: ActiveTimerState) => setup({ timers: [item(ID_X, state)] });

  it('is null on an on-time live ring from the deadline', () => {
    const r = setup();
    r.controller.start(SPEC);
    r.scheduler.advance(10_000);
    expect(view(r.controller).state.status).toBe('ringing');
    expect(view(r.controller).lateRing).toBeNull();
    expect(r.onRingingChange).toHaveBeenCalledTimes(1);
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
      const seen: TimerController['getSnapshot'] extends () => infer S ? S[] : never = [];
      r.controller.subscribe(() => seen.push(r.controller.getSnapshot()));
      r.visibility.wake();
      const first = seen[0]!.timers[0]!;
      expect(first.state.status).toBe('ringing');
      expect(first.lateRing).toEqual(
        late ? { endedAtMs: T0 + 10_000, ringStartedAtMs: T0 + 10_000 + extra } : null,
      );
      expect(r.onRingingChange).toHaveBeenCalledTimes(1);
      expect(JSON.stringify([...r.backend.data.values()])).not.toContain('lateRing');
    }
  });

  it('boots a stored running state: late at 61 s, null at 30 s', () => {
    expect(view(seeded(RUN(T0 - 61_000)).controller).lateRing).toEqual({
      endedAtMs: T0 - 61_000,
      ringStartedAtMs: T0,
    });
    const r = seeded(RUN(T0 - 30_000));
    expect(view(r.controller).state.status).toBe('ringing');
    expect(view(r.controller).lateRing).toBeNull();
  });

  it('boots a stored ringing state: late when old, null when the end is in the future', () => {
    expect(view(seeded(RING(T0 - 120_000)).controller).lateRing).not.toBeNull();
    expect(view(seeded(RING(T0 + 5000)).controller).lateRing).toBeNull();
  });

  it('adopts a running state that ended 2 min ago as late without writing', () => {
    const r = setup();
    otherTabWrites(r, [item(ID_X, RUN(T0 - 120_000))]);
    expect(view(r.controller).lateRing).toEqual({
      endedAtMs: T0 - 120_000,
      ringStartedAtMs: T0,
    });
    expect(r.writeSpy).not.toHaveBeenCalled();
  });

  it('keeps the value for a ring with the same endedAtMs, replaces it for a different one', () => {
    const r = setup();
    const id = startId(r.controller, SPEC);
    r.scheduler.advance(10_000);
    const ended = T0 + 10_000;
    const before = view(r.controller);
    otherTabWrites(r, [item(id, RING(ended))]);
    expect(view(r.controller).lateRing).toBeNull();
    expect(view(r.controller).lateRing).toBe(before.lateRing);
    r.clock.set(ended + 200_000);
    otherTabWrites(r, [item(id, RING(ended - 150_000))]);
    expect(view(r.controller).lateRing).toEqual({
      endedAtMs: ended - 150_000,
      ringStartedAtMs: ended + 200_000,
    });
    const late = view(r.controller).lateRing;
    otherTabWrites(r, [item(id, RING(ended - 150_000))]);
    expect(view(r.controller).lateRing).toBe(late);
  });

  it('is null after stop, addMinute and start from a late ring', () => {
    const r = seeded(RING(T0 - 120_000));
    r.controller.stop(ID_X);
    expect(r.controller.getSnapshot().timers).toEqual([]);
    const q = seeded(RING(T0 - 120_000));
    q.controller.start(SPEC);
    expect(only(q.controller).lateRing).toBeNull();
    const p = seeded(RING(T0 - 120_000));
    p.controller.addMinute(ID_X);
    expect(view(p.controller).lateRing).toBeNull();
    p.scheduler.advance(60_000);
    expect(view(p.controller).state.status).toBe('ringing');
    expect(view(p.controller).lateRing).toBeNull();
  });
});

describe('createTimerController: adjust (B1)', () => {
  const LONG: TimerSpec = { label: 'Tea', durationSeconds: 240 };

  it('running +60 000: returns true, writes once, re-arms the deadline 60 s later', () => {
    const t = setup();
    const id = startId(t.controller, LONG);
    t.writeSpy.mockClear();
    expect(t.controller.adjust(id, 60_000)).toBe(true);
    expect(t.writeSpy).toHaveBeenCalledTimes(1);
    expect(storedTimers(t.backend)).toContain(String(T0 + 300_000));
    expect(storedTimers(t.backend)).toContain('300000');
    t.scheduler.advance(240_000);
    expect(t.onRingingChange).not.toHaveBeenCalled();
    t.scheduler.advance(60_000);
    expect(t.onRingingChange).toHaveBeenCalledTimes(1);
  });

  it('positive control: without the adjust the ring fires at the old time', () => {
    const t = setup();
    t.controller.start(LONG);
    t.scheduler.advance(240_000);
    expect(t.onRingingChange).toHaveBeenCalledTimes(1);
  });

  it('paused -60 000 returns true and stays paused', () => {
    const t = setup({
      timers: [
        item(ID_X, { status: 'paused', timer: LONG, remainingMs: 120_000, segmentMs: 240_000 }),
      ],
    });
    expect(t.controller.adjust(ID_X, -60_000)).toBe(true);
    expect(view(t.controller).state).toEqual({
      status: 'paused',
      timer: LONG,
      remainingMs: 60_000,
      segmentMs: 180_000,
    });
    expect(view(t.controller).remainingMs).toBe(60_000);
  });

  it('unknown id, ringing and an ignored delta return false and write nothing', () => {
    const none = setup();
    expect(none.controller.adjust(ID_X, 60_000)).toBe(false);
    const ringing = setup({
      timers: [item(ID_X, { status: 'ringing', timer: LONG, endedAtMs: T0 })],
    });
    ringing.writeSpy.mockClear();
    expect(ringing.controller.adjust(ID_X, 60_000)).toBe(false);
    const run = setup();
    const id = startId(run.controller, LONG);
    run.writeSpy.mockClear();
    expect(run.controller.adjust(id, 0)).toBe(false);
    expect(none.writeSpy).not.toHaveBeenCalled();
    expect(ringing.writeSpy).not.toHaveBeenCalled();
    expect(run.writeSpy).not.toHaveBeenCalled();
    expect(run.controller.adjust(id, 60_000)).toBe(true);
    expect(run.writeSpy).toHaveBeenCalledTimes(1);
  });

  it('another controller adopts the adjusted state without a rebase, and a boot restores it', () => {
    const a = setup();
    const id = startId(a.controller, LONG);
    a.controller.adjust(id, 60_000);
    const expected = { ...running(LONG, T0 + 300_000), segmentMs: 300_000 };
    expect(view(a.controller).state).toEqual(expected);
    const b = setup();
    b.backend.data.set('chronograph.timers', storedTimers(a.backend)!);
    b.events.emit('chronograph.timers', null);
    expect(view(b.controller).state).toEqual(expected);
    const c = setup({ timers: [item(id, expected)] });
    expect(view(c.controller).state).toEqual(expected);
  });
});

describe('createTimerController: clearLabel (B22)', () => {
  const LONG: TimerSpec = { label: 'tea', durationSeconds: 240 };

  it('running: true, label null, same deadline, one write, ring at the original time with label null', () => {
    const t = setup();
    const id = startId(t.controller, LONG);
    const before = view(t.controller);
    t.writeSpy.mockClear();
    expect(t.controller.clearLabel(id)).toBe(true);
    const after = view(t.controller);
    expect(after).not.toBe(before);
    expect(after.state).toEqual({
      status: 'running',
      timer: { label: null, durationSeconds: 240 },
      endsAtMs: T0 + 240_000,
      segmentMs: 240_000,
    });
    expect(t.writeSpy).toHaveBeenCalledTimes(1);
    expect(storedTimers(t.backend)).toContain('"label":null');
    t.scheduler.advance(240_000);
    expect(t.onRingingChange).toHaveBeenCalledTimes(1);
    expect(t.onRingingChange).toHaveBeenCalledWith([
      { id, timer: { label: null, durationSeconds: 240 } },
    ]);
  });

  it('paused: true, still paused, same remainingMs', () => {
    const t = setup({
      timers: [
        item(ID_X, { status: 'paused', timer: LONG, remainingMs: 100_000, segmentMs: 240_000 }),
      ],
    });
    expect(t.controller.clearLabel(ID_X)).toBe(true);
    expect(view(t.controller).state).toMatchObject({ status: 'paused', remainingMs: 100_000 });
  });

  it('unknown id, ringing and unnamed return false and write nothing; a second clear is false', () => {
    const none = setup();
    const ringing = setup({
      timers: [item(ID_X, { status: 'ringing', timer: LONG, endedAtMs: T0 })],
    });
    const unnamed = setup();
    const unnamedId = startId(unnamed.controller, { label: null, durationSeconds: 60 });
    for (const x of [none, ringing, unnamed]) x.writeSpy.mockClear();
    expect(none.controller.clearLabel(ID_X)).toBe(false);
    expect(ringing.controller.clearLabel(ID_X)).toBe(false);
    expect(unnamed.controller.clearLabel(unnamedId)).toBe(false);
    for (const x of [none, ringing, unnamed]) expect(x.writeSpy).not.toHaveBeenCalled();
    const named = setup();
    const id = startId(named.controller, LONG);
    named.writeSpy.mockClear();
    expect(named.controller.clearLabel(id)).toBe(true);
    expect(named.writeSpy).toHaveBeenCalledTimes(1);
    expect(named.controller.clearLabel(id)).toBe(false);
  });

  it('another controller adopts the cleared state, and a boot restores it', () => {
    const a = setup();
    const id = startId(a.controller, LONG);
    a.controller.clearLabel(id);
    const b = setup();
    b.backend.data.set('chronograph.timers', storedTimers(a.backend)!);
    b.events.emit('chronograph.timers', null);
    expect(view(b.controller).state).toEqual(view(a.controller).state);
    const c = setup({ timers: [item(id, view(a.controller).state)] });
    expect(view(c.controller).state).toEqual(view(a.controller).state);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// B16d: the set, the deadline and display ticks, the re-read, the import and the start guard (design 3.17.3, ADR 0012)
// ---------------------------------------------------------------------------------------------------------------------
describe('B16d (1) one deadline for the whole set', () => {
  it('arms one timeout at the earliest end and the next one after it rings', () => {
    const t = setup({ capacity: 4 });
    t.visibility.setVisible(false); // no display ticks: every pending timeout is the deadline
    const setSpy = vi.spyOn(t.scheduler, 'setTimeout');
    startId(t.controller, { label: 'a', durationSeconds: 30 });
    startId(t.controller, { label: 'b', durationSeconds: 10 });
    startId(t.controller, { label: 'c', durationSeconds: 20 });
    expect(t.scheduler.pendingCount).toBe(1);
    expect(setSpy.mock.calls.at(-1)![1]).toBe(10_000); // the earliest end
    t.scheduler.advance(10_000);
    expect(t.controller.getSnapshot().timers.map((v) => v.state.status)).toEqual([
      'running',
      'ringing',
      'running',
    ]);
    expect(t.scheduler.pendingCount).toBe(1);
    expect(setSpy.mock.calls.at(-1)![1]).toBe(10_000); // c ends 10 s after b
    t.scheduler.advance(10_000);
    expect(view(t.controller, 2).state.status).toBe('ringing');
    expect(t.scheduler.pendingCount).toBe(1);
    t.scheduler.advance(10_000);
    expect(view(t.controller, 0).state.status).toBe('ringing');
    expect(t.scheduler.pendingCount).toBe(0);
    expect(t.onRingingChange).toHaveBeenCalledTimes(3);
    expect(t.onRingingChange.mock.calls.at(-1)![0]).toHaveLength(3);
  });
});

describe('B16d (2) one display timeout, per-tile re-render', () => {
  it('arms one display timeout at the nearest boundary and keeps the views of unchanged timers', () => {
    const t = setup({ capacity: 4 });
    const setSpy = vi.spyOn(t.scheduler, 'setTimeout');
    startId(t.controller, { label: 'a', durationSeconds: 10 });
    t.scheduler.advance(300);
    startId(t.controller, { label: 'b', durationSeconds: 20 });
    startId(t.controller, { label: 'c', durationSeconds: 30 });
    expect(t.scheduler.pendingCount).toBe(2); // one deadline, one display
    // a has 9 700 ms left, so its second changes in 700 ms; b and c are on their boundary (1 000 ms away).
    expect(setSpy.mock.calls.at(-1)![1]).toBe(700);
    const before = t.controller.getSnapshot();
    t.scheduler.advance(700);
    const after = t.controller.getSnapshot();
    expect(after.timers[0]).not.toBe(before.timers[0]);
    expect(after.timers[0]!.remainingMs).toBe(9000);
    expect(after.timers[1]).toBe(before.timers[1]);
    expect(after.timers[2]).toBe(before.timers[2]);
    expect(t.scheduler.pendingCount).toBe(2);
  });
});

describe('B16d (3) every action re-reads', () => {
  it('keeps a value written behind its back when another timer is paused', () => {
    const t = setup({ capacity: 4 });
    const a = startId(t.controller, { label: 'a', durationSeconds: 100 });
    const b = startId(t.controller, { label: 'b', durationSeconds: 200 });
    const stored = t.storage.read(timersKey);
    // Another tab added x; no event reaches this tab.
    const x = item(ID_X, running({ label: 'x', durationSeconds: 300 }, T0 + 300_000));
    t.backend.data.set('chronograph.timers', JSON.stringify(timersKey.encode([...stored, x])));
    t.controller.pause(a);
    const snap = t.controller.getSnapshot();
    expect(snap.timers.map((v) => v.id)).toEqual([a, b, ID_X]);
    expect(snap.timers[0]!.state.status).toBe('paused');
    expect(t.storage.read(timersKey).map((i) => i.id)).toEqual([a, b, ID_X]);
    expect(t.storage.read(timersKey)[0]!.state.status).toBe('paused');
  });

  it('positive control: the same controller without the foreign write holds two', () => {
    const t = setup({ capacity: 4 });
    const a = startId(t.controller, { label: 'a', durationSeconds: 100 });
    startId(t.controller, { label: 'b', durationSeconds: 200 });
    t.controller.pause(a);
    expect(t.controller.getSnapshot().timers).toHaveLength(2);
  });
});

describe('B16d (4) import of chronograph.active', () => {
  const OLD = running(SPEC, T0 + 5000);

  it('turns a stored running timer into one timer, writing timers before removing active', () => {
    const backend = new FakeBackend();
    const log: string[] = [];
    const set = backend.setItem.bind(backend);
    const remove = backend.removeItem.bind(backend);
    backend.data.set('chronograph.active', JSON.stringify(activeKey.encode(OLD)));
    backend.setItem = (k, v) => {
      log.push(`set ${k}`);
      set(k, v);
    };
    backend.removeItem = (k) => {
      log.push(`remove ${k}`);
      remove(k);
    };
    const r = setup({ backend });
    const imported = only(r.controller);
    expect(imported.state).toEqual(OLD);
    expect(imported.id).toBe(legacyTimerId(OLD));
    const writeIndex = log.indexOf('set chronograph.timers');
    const removeIndex = log.indexOf('remove chronograph.active');
    expect(writeIndex).toBeGreaterThanOrEqual(0);
    expect(removeIndex).toBeGreaterThan(writeIndex);
    expect(backend.data.has('chronograph.active')).toBe(false);
    expect(r.storage.read(timersKey)).toEqual([{ id: legacyTimerId(OLD), state: OLD }]);
  });

  it('two controllers importing the same value end with one timer', () => {
    const backend = new FakeBackend();
    backend.data.set('chronograph.active', JSON.stringify(activeKey.encode(OLD)));
    const a = setup({ backend });
    const b = setup({ backend });
    expect(a.controller.getSnapshot().timers).toHaveLength(1);
    expect(b.controller.getSnapshot().timers).toHaveLength(1);
    expect(a.storage.read(timersKey)).toHaveLength(1);
    // Both read the value before either wrote: the same derived id keeps one timer.
    const c = setup({ backend });
    otherTabWritesActive(c, OLD);
    expect(c.controller.getSnapshot().timers).toHaveLength(1);
    expect(c.storage.read(timersKey)).toHaveLength(1);
    expect(a.controller.getSnapshot().timers[0]!.id).toBe(b.controller.getSnapshot().timers[0]!.id);
  });

  it('with 4 held the key stays', () => {
    const four = [1, 2, 3, 4].map((n) =>
      item(
        `30000000-0000-4000-8000-00000000000${n}`,
        running({ label: `t${n}`, durationSeconds: 60 }, T0 + 60_000),
      ),
    );
    const backend = new FakeBackend();
    backend.data.set('chronograph.active', JSON.stringify(activeKey.encode(OLD)));
    const r = setup({ timers: four, backend });
    expect(r.controller.getSnapshot().timers).toHaveLength(4);
    expect(backend.data.has('chronograph.active')).toBe(true);
    expect(r.storage.read(timersKey)).toHaveLength(4);
  });

  it('with v2 stored in chronograph.timers nothing is imported and active stays byte-identical', () => {
    const activeText = JSON.stringify(activeKey.encode(OLD));
    const v2 = setup();
    v2.backend.data.set('chronograph.timers', JSON.stringify({ version: 2, items: [] }));
    v2.backend.data.set('chronograph.active', activeText);
    otherTabWritesActive(v2, OLD);
    expect(v2.controller.getSnapshot().timers).toEqual([]);
    expect(v2.backend.data.get('chronograph.active')).toBe(activeText);
    // positive control: with no v2 the same value imports
    const v1 = setup();
    otherTabWritesActive(v1, OLD);
    expect(v1.controller.getSnapshot().timers).toHaveLength(1);
    expect(v1.backend.data.has('chronograph.active')).toBe(false);
  });

  it('an active equal to the timer already held is removed and the held timer is kept as it is', () => {
    const t = setup({ capacity: 4 });
    otherTabWritesActive(t, OLD);
    const held = only(t.controller);
    t.backend.data.set('chronograph.active', JSON.stringify(activeKey.encode(OLD)));
    t.events.emit('chronograph.active', null);
    expect(t.backend.data.has('chronograph.active')).toBe(false);
    expect(only(t.controller)).toBe(held);
  });

  it('keeps active when the held timer with the same id has a different spec', () => {
    // Force the id: a held timer whose id equals legacyTimerId(OLD) but whose label differs.
    const legacyId = legacyTimerId(OLD);
    const differing = item(
      legacyId,
      running({ label: 'different', durationSeconds: 10 }, T0 + 5000),
    );
    const backend2 = new FakeBackend();
    const t = setup({ timers: [differing], backend: backend2 });
    backend2.data.set('chronograph.active', JSON.stringify(activeKey.encode(OLD)));
    t.events.emit('chronograph.active', null);
    expect(backend2.data.has('chronograph.active')).toBe(true);
    expect(only(t.controller).state.timer.label).toBe('different');
    // positive control: the equal spec is removed
    const equal = item(legacyId, OLD);
    const backend3 = new FakeBackend();
    const u = setup({ timers: [equal], backend: backend3 });
    backend3.data.set('chronograph.active', JSON.stringify(activeKey.encode(OLD)));
    u.events.emit('chronograph.active', null);
    expect(backend3.data.has('chronograph.active')).toBe(false);
  });

  it('a long-expired active timer becomes a missed entry with its derived id and the key goes', () => {
    const old = running(SPEC, T0 - 4_000_000);
    const backend = new FakeBackend();
    backend.data.set('chronograph.active', JSON.stringify(activeKey.encode(old)));
    const r = setup({ backend });
    expect(r.controller.getSnapshot().timers).toEqual([]);
    expect(r.controller.getSnapshot().missed).toHaveLength(1);
    expect(r.controller.getSnapshot().missed[0]).toMatchObject({
      timer: SPEC,
      endedAtMs: T0 - 4_000_000,
    });
    expect(backend.data.has('chronograph.active')).toBe(false);
  });

  it('an imported ringing timer rings and a paused one stays paused', () => {
    const backend = new FakeBackend();
    backend.data.set(
      'chronograph.active',
      JSON.stringify(activeKey.encode({ status: 'ringing', timer: SPEC, endedAtMs: T0 - 1000 })),
    );
    const r = setup({ backend });
    expect(only(r.controller).state.status).toBe('ringing');
    expect(r.onRingingChange).toHaveBeenCalledTimes(1);
    const b2 = new FakeBackend();
    b2.data.set(
      'chronograph.active',
      JSON.stringify(
        activeKey.encode({ status: 'paused', timer: SPEC, remainingMs: 4000, segmentMs: 10_000 }),
      ),
    );
    expect(only(setup({ backend: b2 }).controller).state.status).toBe('paused');
  });
});

describe('B16d (5) start guard', () => {
  const L0: TimerSet = [item(ID_X, running({ label: 'x', durationSeconds: 600 }, T0 + 600_000))];

  function guardSetup() {
    const backend = new FakeBackend();
    const a = setup({ capacity: 4, backend, timers: L0 });
    return { a, backend };
  }

  it('re-adds a started timer that an older list lacks, and keeps both when the late event arrives', () => {
    const { a, backend } = guardSetup();
    const y1 = startId(a.controller, { label: 'y1', durationSeconds: 100 });
    // An older list from another tab (without y1) lands with no event yet.
    const l1 = JSON.stringify(timersKey.encode(L0));
    backend.data.set('chronograph.timers', l1);
    a.clock.advance(500);
    const y2 = startId(a.controller, { label: 'y2', durationSeconds: 200 });
    expect(a.storage.read(timersKey).map((i) => i.id)).toEqual([ID_X, y1, y2]);
    const written = backend.data.get('chronograph.timers');
    a.events.emit('chronograph.timers', l1);
    expect(a.controller.getSnapshot().timers.map((v) => v.id)).toEqual([ID_X, y1, y2]);
    expect(backend.data.get('chronograph.timers')).toBe(written);
  });

  it('variant: a timer paused before the older list landed is re-added paused', () => {
    const { a, backend } = guardSetup();
    const y1 = startId(a.controller, { label: 'y1', durationSeconds: 100 });
    a.controller.pause(y1);
    backend.data.set('chronograph.timers', JSON.stringify(timersKey.encode(L0)));
    a.clock.advance(500);
    startId(a.controller, { label: 'y2', durationSeconds: 200 });
    const stored = a.storage.read(timersKey);
    expect(stored.find((i) => i.id === y1)!.state.status).toBe('paused');
  });

  it('after 2 s a missing started id is not re-added (positive control: within 2 s it is)', () => {
    const { a, backend } = guardSetup();
    const y1 = startId(a.controller, { label: 'y1', durationSeconds: 100 });
    backend.data.set('chronograph.timers', JSON.stringify(timersKey.encode(L0)));
    a.clock.advance(START_GUARD_MS - 1);
    a.events.emit('chronograph.timers', null);
    expect(a.controller.getSnapshot().timers.map((v) => v.id)).toContain(y1);
    // second pass: the older list lands again, now past the window
    backend.data.set('chronograph.timers', JSON.stringify(timersKey.encode(L0)));
    a.clock.advance(1);
    a.events.emit('chronograph.timers', null);
    expect(a.controller.getSnapshot().timers.map((v) => v.id)).toEqual([ID_X]);
  });

  it("a clock step back after a start expires the guard, so another tab's stop stands (T23)", () => {
    const { a, backend } = guardSetup();
    const y1 = startId(a.controller, { label: 'y1', durationSeconds: 100 });
    backend.data.set('chronograph.timers', JSON.stringify(timersKey.encode(L0)));
    a.clock.advance(-3_600_000);
    a.events.emit('chronograph.timers', null);
    expect(a.controller.getSnapshot().timers.map((v) => v.id)).toEqual([ID_X]);
    // Later reads still leave it out.
    a.clock.advance(500);
    a.events.emit('chronograph.timers', null);
    expect(a.controller.getSnapshot().timers.map((v) => v.id)).not.toContain(y1);
  });

  it('positive control for the step back: without it the guard re-adds the timer inside 2 s', () => {
    const { a, backend } = guardSetup();
    const y1 = startId(a.controller, { label: 'y1', durationSeconds: 100 });
    backend.data.set('chronograph.timers', JSON.stringify(timersKey.encode(L0)));
    a.clock.advance(500);
    a.events.emit('chronograph.timers', null);
    expect(a.controller.getSnapshot().timers.map((v) => v.id)).toContain(y1);
  });

  it('two controllers starting in the same tick end with both timers in both and in storage', () => {
    const backend = new FakeBackend();
    const clock = new FakeClock(T0);
    const a = setup({ capacity: 4, backend, clock, idHead: '40000000' });
    const b = setup({ capacity: 4, backend, clock, idHead: '50000000' });
    const ia = startId(a.controller, { label: 'a', durationSeconds: 60 });
    const ib = startId(b.controller, { label: 'b', durationSeconds: 60 });
    a.events.emit('chronograph.timers', null);
    b.events.emit('chronograph.timers', null);
    expect(a.controller.getSnapshot().timers.map((v) => v.id)).toEqual([ia, ib]);
    expect(b.controller.getSnapshot().timers.map((v) => v.id)).toEqual([ia, ib]);
    expect(a.storage.read(timersKey).map((i) => i.id)).toEqual([ia, ib]);
  });

  it('(a) under capacity 1 a double start replaces: refusedStarts stays 0 and the first is not re-added', () => {
    const t = setup({ capacity: 1 });
    startId(t.controller, { label: 'x', durationSeconds: 60 });
    t.clock.advance(100);
    const y = startId(t.controller, { label: 'y', durationSeconds: 90 });
    t.events.emit('chronograph.timers', null);
    expect(t.controller.getSnapshot().refusedStarts).toBe(0);
    expect(t.controller.getSnapshot().timers.map((v) => v.id)).toEqual([y]);
    expect(t.storage.read(timersKey).map((i) => i.id)).toEqual([y]);
  });

  it('(b) a timer started and stopped within 2 s does not come back (positive control without the stop)', () => {
    const t = setup({ capacity: 4 });
    const z = startId(t.controller, { label: 'z', durationSeconds: 60 });
    t.controller.stop(z);
    t.backend.data.set('chronograph.timers', JSON.stringify(timersKey.encode(L0)));
    t.events.emit('chronograph.timers', null);
    expect(t.controller.getSnapshot().timers.map((v) => v.id)).toEqual([ID_X]);
    // control: the same read without the stop re-adds it
    const u = setup({ capacity: 4 });
    const z2 = startId(u.controller, { label: 'z', durationSeconds: 60 });
    u.backend.data.set('chronograph.timers', JSON.stringify(timersKey.encode(L0)));
    u.events.emit('chronograph.timers', null);
    expect(u.controller.getSnapshot().timers.map((v) => v.id)).toEqual([ID_X, z2]);
  });

  it('(c) with 4 stored by another controller and this start missing, two reads count one refusal', () => {
    const t = setup({ capacity: 4 });
    startId(t.controller, { label: 'w', durationSeconds: 60 });
    const four = [1, 2, 3, 4].map((n) =>
      item(
        `30000000-0000-4000-8000-00000000000${n}`,
        running({ label: `t${n}`, durationSeconds: 60 }, T0 + 60_000),
      ),
    );
    t.backend.data.set('chronograph.timers', JSON.stringify(timersKey.encode(four)));
    t.events.emit('chronograph.timers', null);
    expect(t.controller.getSnapshot().refusedStarts).toBe(1);
    t.events.emit('chronograph.timers', null);
    expect(t.controller.getSnapshot().refusedStarts).toBe(1);
    expect(t.controller.getSnapshot().timers).toHaveLength(4);
  });

  it('forgets a recent start that this tab no longer holds', () => {
    const t = setup({ capacity: 4 });
    const y = startId(t.controller, { label: 'y', durationSeconds: 60 });
    // Another tab replaced the list without y: the first read drops it from memory and nothing re-adds it later.
    t.backend.data.set('chronograph.timers', JSON.stringify(timersKey.encode(L0)));
    t.clock.advance(START_GUARD_MS * 2);
    t.events.emit('chronograph.timers', null);
    expect(t.controller.getSnapshot().timers.map((v) => v.id)).toEqual([ID_X]);
    t.clock.advance(-START_GUARD_MS * 2 + 100);
    t.events.emit('chronograph.timers', null);
    expect(t.controller.getSnapshot().timers.map((v) => v.id)).toEqual([ID_X]);
    expect(y).not.toBe(ID_X);
  });

  it('drops a recent start that is no longer held without a refusal', () => {
    const t = setup({ capacity: 4 });
    startId(t.controller, { label: 'y', durationSeconds: 60 });
    // Another tab stops y (an empty list). The first read drops it from memory; a later list does not bring it back.
    t.backend.data.delete('chronograph.timers');
    t.clock.advance(START_GUARD_MS * 2);
    t.events.emit('chronograph.timers', null);
    expect(t.controller.getSnapshot().timers).toEqual([]);
    t.clock.set(T0 + 100);
    t.backend.data.set('chronograph.timers', JSON.stringify(timersKey.encode(L0)));
    t.events.emit('chronograph.timers', null);
    expect(t.controller.getSnapshot().timers.map((v) => v.id)).toEqual([ID_X]);
    expect(t.controller.getSnapshot().refusedStarts).toBe(0);
  });
});

describe('B16d (6) an event with an older value', () => {
  it('shows the stored list and ignores the delivered value', () => {
    const t = setup({ capacity: 4 });
    const a = startId(t.controller, { label: 'a', durationSeconds: 100 });
    t.events.emit('chronograph.timers', JSON.stringify({ version: 1, items: [] }));
    expect(t.controller.getSnapshot().timers.map((v) => v.id)).toEqual([a]);
    t.events.emit('chronograph.timers', null);
    expect(t.controller.getSnapshot().timers.map((v) => v.id)).toEqual([a]);
  });
});

describe('B16d (7) ownedByNewer', () => {
  it('keeps timers in memory only, ignores events, and says so; a removed v2 value ends it and saves the timers', () => {
    const t = setup({ capacity: 4 });
    const v2 = JSON.stringify({ version: 2, items: [{ id: 'x' }] });
    t.backend.data.set('chronograph.timers', v2);
    const a = startId(t.controller, { label: 'a', durationSeconds: 100 });
    expect(t.controller.getSnapshot().newerVersionOwnsTimers).toBe(true);
    expect(t.backend.data.get('chronograph.timers')).toBe(v2);
    t.controller.pause(a);
    expect(view(t.controller).state.status).toBe('paused');
    expect(t.backend.data.get('chronograph.timers')).toBe(v2);
    t.events.emit('chronograph.timers', null);
    expect(t.controller.getSnapshot().timers).toHaveLength(1);
    t.visibility.wake();
    expect(t.backend.data.get('chronograph.timers')).toBe(v2);
    // A tick that rings while owned does not write either.
    t.controller.resume(a);
    t.scheduler.advance(100_000);
    expect(view(t.controller).state.status).toBe('ringing');
    expect(t.backend.data.get('chronograph.timers')).toBe(v2);
    // The v2 value goes away: the flag clears on the next read and the held timer is saved, not dropped.
    t.backend.data.delete('chronograph.timers');
    t.events.emit('chronograph.timers', null);
    expect(t.controller.getSnapshot().newerVersionOwnsTimers).toBe(false);
    expect(t.controller.getSnapshot().timers.map((v) => v.id)).toEqual([a]);
    expect(t.storage.read(timersKey).map((i) => i.id)).toEqual([a]);
  });

  it('when the stored list already holds the timers kept meanwhile, nothing is added twice', () => {
    const t = setup({ capacity: 4 });
    t.backend.data.set('chronograph.timers', JSON.stringify({ version: 2, items: [] }));
    const a = startId(t.controller, { label: 'a', durationSeconds: 100 });
    otherTabWrites(t, [item(a, view(t.controller).state)]);
    expect(t.controller.getSnapshot().newerVersionOwnsTimers).toBe(false);
    expect(t.controller.getSnapshot().timers.map((v) => v.id)).toEqual([a]);
  });
});

describe('B16d (8) the missed rule', () => {
  const late = running(SPEC, T0 - 4_000_000);

  it('a held running timer read back more than 60 min past its end rings, with no missed entry', () => {
    const t = setup({ capacity: 4 });
    t.visibility.setVisible(false);
    const id = startId(t.controller, SPEC);
    t.clock.advance(4_000_000);
    // Another tab re-wrote the list as the stale running value; this tab holds the timer, so it rings.
    otherTabWrites(t, [item(id, running(SPEC, T0 + 10_000))]);
    expect(only(t.controller).state.status).toBe('ringing');
    expect(t.controller.getSnapshot().missed).toEqual([]);
  });

  it('the same stored value in a fresh controller that does not hold it gives a missed entry', () => {
    const t = setup({ capacity: 4 });
    t.clock.advance(4_000_000);
    otherTabWrites(t, [item(ID_X, late)]);
    expect(t.controller.getSnapshot().timers).toEqual([]);
    expect(t.controller.getSnapshot().missed).toHaveLength(1);
    // The same entry is not listed twice by a second read
    t.events.emit('chronograph.timers', null);
    expect(t.controller.getSnapshot().missed).toHaveLength(1);
  });
});

describe('B16d (9) capacity', () => {
  it('capacity 1 replaces on start, has no duplicate rule, and refuses with two held', () => {
    const t = setup({ capacity: 1 });
    const first = startId(t.controller, SPEC);
    const second = t.controller.start(SPEC);
    expect(second.status).toBe('started');
    expect(t.controller.getSnapshot().timers).toHaveLength(1);
    expect(view(t.controller).id).not.toBe(first);
    t.clock.advance(START_GUARD_MS);
    otherTabWrites(t, [
      item(ID_X, running(SPEC, T0 + 5000 + START_GUARD_MS)),
      item(ID_Y, running(SPEC, T0 + 6000 + START_GUARD_MS)),
    ]);
    expect(t.controller.getSnapshot().timers).toHaveLength(2);
    const full = t.controller.start(SPEC);
    expect(full).toEqual({ status: 'full' });
    expect(t.controller.getSnapshot().refusedStarts).toBe(1);
    expect(t.controller.getSnapshot().timers).toHaveLength(2);
  });

  it('capacity 1 adopts 3 stored items (2 ringing), holds them all and never re-adds a fourth', () => {
    const items: TimerSet = [
      item(ID_X, {
        status: 'ringing',
        timer: { label: 'x', durationSeconds: 5 },
        endedAtMs: T0 - 2000,
      }),
      item(ID_Y, {
        status: 'ringing',
        timer: { label: 'y', durationSeconds: 5 },
        endedAtMs: T0 - 1000,
      }),
      item(
        '20000000-0000-4000-8000-0000000000cc',
        running({ label: 'z', durationSeconds: 60 }, T0 + 60_000),
      ),
    ];
    const t = setup({ capacity: 1, timers: items });
    expect(t.controller.getSnapshot().timers).toHaveLength(3);
    expect(t.onRingingChange).toHaveBeenLastCalledWith([
      { id: ID_X, timer: { label: 'x', durationSeconds: 5 } },
      { id: ID_Y, timer: { label: 'y', durationSeconds: 5 } },
    ]);
    // The guard's own start beyond capacity: nothing is re-added, one refusal.
    const four = setup({ capacity: 1 });
    const own = startId(four.controller, { label: 'own', durationSeconds: 60 });
    four.backend.data.set('chronograph.timers', JSON.stringify(timersKey.encode(items)));
    four.events.emit('chronograph.timers', null);
    expect(four.controller.getSnapshot().timers).toHaveLength(3);
    expect(four.controller.getSnapshot().timers.map((v) => v.id)).not.toContain(own);
    expect(four.controller.getSnapshot().refusedStarts).toBe(1);
  });

  it('capacity 4 refuses a fifth start and counts it', () => {
    const t = setup({ capacity: 4 });
    for (let n = 0; n < 4; n += 1)
      startId(t.controller, { label: `t${n}`, durationSeconds: 60 + n });
    const refused = t.controller.start({ label: 'fifth', durationSeconds: 99 });
    expect(refused).toEqual({ status: 'full' });
    expect(t.controller.getSnapshot().refusedStarts).toBe(1);
    expect(t.controller.getSnapshot().timers).toHaveLength(4);
  });
});

describe('start: duplicates, ids and drops (contract 2.0.0)', () => {
  it('a repeat of the same timer within 1 s is a duplicate that restarts the window', () => {
    const t = setup({ capacity: 4 });
    const id = startId(t.controller, SPEC);
    t.clock.advance(DUPLICATE_START_MS - 1);
    const again: StartResult = t.controller.start({ label: 'tea', durationSeconds: 10 });
    expect(again).toEqual({ status: 'duplicate', id });
    t.clock.advance(DUPLICATE_START_MS - 1); // 1 s after the repeat, not after the start
    expect(t.controller.start(SPEC)).toEqual({ status: 'duplicate', id });
    t.clock.advance(DUPLICATE_START_MS);
    expect(t.controller.start(SPEC).status).toBe('started');
    expect(t.controller.getSnapshot().timers).toHaveLength(2);
  });

  it('is not a duplicate when the first timer is gone or the spec differs', () => {
    const t = setup({ capacity: 4 });
    const id = startId(t.controller, SPEC);
    expect(t.controller.start({ label: 'other', durationSeconds: 10 }).status).toBe('started');
    t.controller.stop(id);
    expect(t.controller.start({ label: 'other', durationSeconds: 10 }).status).toBe('duplicate');
    const u = setup({ capacity: 4 });
    const first = startId(u.controller, SPEC);
    u.controller.stop(first);
    expect(u.controller.start(SPEC).status).toBe('started');
  });

  it('a refused start forgets the previous attempt', () => {
    const t = setup({ capacity: 4 });
    for (let n = 0; n < 4; n += 1)
      startId(t.controller, { label: `t${n}`, durationSeconds: 60 + n });
    expect(t.controller.start(SPEC).status).toBe('full');
    expect(t.controller.start(SPEC).status).toBe('full');
    expect(t.controller.getSnapshot().refusedStarts).toBe(2);
  });

  it('lastDropAtMs is set by a stop, an adopted shorter list, and cleared by a start', () => {
    const t = setup({ capacity: 4 });
    const a = startId(t.controller, { label: 'a', durationSeconds: 60 });
    const b = startId(t.controller, { label: 'b', durationSeconds: 70 });
    expect(t.controller.getSnapshot().lastDropAtMs).toBeNull();
    t.clock.advance(5);
    t.controller.stop(a);
    expect(t.controller.getSnapshot().lastDropAtMs).toBe(T0 + 5);
    t.clock.advance(5);
    startId(t.controller, { label: 'c', durationSeconds: 80 });
    expect(t.controller.getSnapshot().lastDropAtMs).toBeNull();
    t.clock.advance(START_GUARD_MS);
    otherTabWrites(t, []);
    expect(t.controller.getSnapshot().lastDropAtMs).toBe(T0 + 10 + START_GUARD_MS);
    expect(b).not.toBe(a);
  });

  it('stopRinging stops only the ringing timers named, in one write', () => {
    const t = setup({ capacity: 4 });
    const a = startId(t.controller, { label: 'a', durationSeconds: 10 });
    const b = startId(t.controller, { label: 'b', durationSeconds: 10 });
    const c = startId(t.controller, { label: 'c', durationSeconds: 300 });
    t.scheduler.advance(10_000);
    t.writeSpy.mockClear();
    t.removeSpy.mockClear();
    t.controller.stopRinging([a.toUpperCase(), c, ID_X]);
    expect(t.controller.getSnapshot().timers.map((v) => v.id)).toEqual([b, c]);
    expect(t.writeSpy).toHaveBeenCalledTimes(1);
    expect(t.onRingingChange).toHaveBeenLastCalledWith([
      { id: b, timer: { label: 'b', durationSeconds: 10 } },
    ]);
  });

  it('reset keeps the timer in its place', () => {
    const t = setup({ capacity: 4 });
    const a = startId(t.controller, { label: 'a', durationSeconds: 60 });
    const b = startId(t.controller, { label: 'b', durationSeconds: 70 });
    t.controller.reset(a);
    expect(t.controller.getSnapshot().timers.map((v) => v.id)).toEqual([a, b]);
    expect(view(t.controller, 0).state.status).toBe('paused');
  });

  it('a wake with nothing due re-reads without writing', () => {
    const t = setup({ capacity: 4 });
    startId(t.controller, SPEC);
    t.writeSpy.mockClear();
    t.visibility.wake();
    expect(t.writeSpy).not.toHaveBeenCalled();
  });

  it('a Clock type compiles for fakes', () => {
    const clock: Clock = new FakeClock(1);
    expect(clock.now()).toBe(1);
  });
});
