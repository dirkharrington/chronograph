import { describe, expect, it } from 'vitest';
import {
  CLOCK_SKEW_TOLERANCE_MS,
  LATE_RING_THRESHOLD_MS,
  lateRingAt,
  progress,
  remainingMs,
  RESTORE_RING_WINDOW_MS,
  restoreTimer,
  timerReducer,
  type TimerEvent,
  type TimerSpec,
  type TimerState,
} from './timerMachine';

const tea: TimerSpec = { label: 'tea', durationSeconds: 240 };
const other: TimerSpec = { label: null, durationSeconds: 30 };
const NOW = 1_000_000;

const idle: TimerState = { status: 'idle' };
const running: TimerState = {
  status: 'running',
  timer: tea,
  endsAtMs: NOW + 100_000,
  segmentMs: 240_000,
};
const paused: TimerState = {
  status: 'paused',
  timer: tea,
  remainingMs: 90_000,
  segmentMs: 60_000 + 180_000,
};
const ringing: TimerState = { status: 'ringing', timer: tea, endedAtMs: NOW - 5000 };

const events = {
  start: { type: 'start', timer: other, now: NOW },
  pause: { type: 'pause', now: NOW },
  resume: { type: 'resume', now: NOW },
  reset: { type: 'reset' },
  stop: { type: 'stop' },
  tickBefore: { type: 'tick', now: NOW },
  addMinute: { type: 'addMinute', now: NOW },
} satisfies Record<string, TimerEvent>;

const startedOther: TimerState = {
  status: 'running',
  timer: other,
  endsAtMs: NOW + 30_000,
  segmentMs: 30_000,
};

describe('timerReducer: row idle', () => {
  it('start -> running with endsAt = now + d, segment = d', () => {
    expect(timerReducer(idle, events.start)).toEqual(startedOther);
  });
  it.each(['pause', 'resume', 'reset', 'stop', 'tickBefore', 'addMinute'] as const)(
    '%s returns the same state',
    (name) => {
      expect(timerReducer(idle, events[name])).toBe(idle);
    },
  );
  it('tick at any time is ignored', () => {
    expect(timerReducer(idle, { type: 'tick', now: NOW + 1e9 })).toBe(idle);
  });
});

describe('timerReducer: row running', () => {
  it('start replaces the timer', () => {
    expect(timerReducer(running, events.start)).toEqual(startedOther);
  });
  it('pause -> paused with remaining = endsAt - now and the same segment', () => {
    expect(timerReducer(running, events.pause)).toEqual({
      status: 'paused',
      timer: tea,
      remainingMs: 100_000,
      segmentMs: 240_000,
    });
  });
  it('pause clamps remaining to 0 when already past the end', () => {
    expect(timerReducer(running, { type: 'pause', now: NOW + 500_000 })).toMatchObject({
      status: 'paused',
      remainingMs: 0,
    });
  });
  it('pause clamps remaining to the segment when the clock went backwards', () => {
    expect(timerReducer(running, { type: 'pause', now: NOW - 1_000_000 })).toMatchObject({
      status: 'paused',
      remainingMs: 240_000,
    });
  });
  it('resume is ignored', () => {
    expect(timerReducer(running, events.resume)).toBe(running);
  });
  it('reset -> paused at the full duration (even after +1 min)', () => {
    const afterPlusMinute: TimerState = {
      status: 'running',
      timer: tea,
      endsAtMs: NOW + 30_000,
      segmentMs: 60_000,
    };
    expect(timerReducer(afterPlusMinute, events.reset)).toEqual({
      status: 'paused',
      timer: tea,
      remainingMs: 240_000,
      segmentMs: 240_000,
    });
  });
  it('stop -> idle', () => {
    expect(timerReducer(running, events.stop)).toEqual(idle);
  });
  it('tick before the end returns the same object', () => {
    expect(timerReducer(running, events.tickBefore)).toBe(running);
  });
  it('tick exactly at the end -> ringing with endedAt = endsAt', () => {
    expect(timerReducer(running, { type: 'tick', now: NOW + 100_000 })).toEqual({
      status: 'ringing',
      timer: tea,
      endedAtMs: NOW + 100_000,
    });
  });
  it('a late tick still records endedAt = endsAt', () => {
    expect(timerReducer(running, { type: 'tick', now: NOW + 900_000 })).toMatchObject({
      status: 'ringing',
      endedAtMs: NOW + 100_000,
    });
  });
  it('addMinute is ignored', () => {
    expect(timerReducer(running, events.addMinute)).toBe(running);
  });
});

describe('timerReducer: row paused', () => {
  it('start replaces the timer', () => {
    expect(timerReducer(paused, events.start)).toEqual(startedOther);
  });
  it('pause is ignored', () => {
    expect(timerReducer(paused, events.pause)).toBe(paused);
  });
  it('resume -> running with endsAt = now + remaining, same segment', () => {
    expect(timerReducer(paused, events.resume)).toEqual({
      status: 'running',
      timer: tea,
      endsAtMs: NOW + 90_000,
      segmentMs: 240_000,
    });
  });
  it('reset -> paused at the full duration', () => {
    expect(timerReducer(paused, events.reset)).toEqual({
      status: 'paused',
      timer: tea,
      remainingMs: 240_000,
      segmentMs: 240_000,
    });
  });
  it('stop -> idle', () => {
    expect(timerReducer(paused, events.stop)).toEqual(idle);
  });
  it('tick is ignored, even far in the future', () => {
    expect(timerReducer(paused, { type: 'tick', now: NOW + 1e9 })).toBe(paused);
  });
  it('addMinute is ignored', () => {
    expect(timerReducer(paused, events.addMinute)).toBe(paused);
  });
});

describe('timerReducer: row ringing', () => {
  it('start replaces the timer', () => {
    expect(timerReducer(ringing, events.start)).toEqual(startedOther);
  });
  it.each(['pause', 'resume', 'reset'] as const)('%s is ignored', (name) => {
    expect(timerReducer(ringing, events[name])).toBe(ringing);
  });
  it('stop -> idle', () => {
    expect(timerReducer(ringing, events.stop)).toEqual(idle);
  });
  it('tick is ignored', () => {
    expect(timerReducer(ringing, { type: 'tick', now: NOW + 1e9 })).toBe(ringing);
  });
  it('addMinute -> running for 60 s with segment 60 s', () => {
    expect(timerReducer(ringing, events.addMinute)).toEqual({
      status: 'running',
      timer: tea,
      endsAtMs: NOW + 60_000,
      segmentMs: 60_000,
    });
  });
});

describe('remainingMs', () => {
  it('running: endsAt - now', () => {
    expect(remainingMs(running, NOW)).toBe(100_000);
  });
  it('running: never below 0', () => {
    expect(remainingMs(running, NOW + 1e9)).toBe(0);
  });
  it('running: never above the segment when the clock moves backwards', () => {
    expect(remainingMs(running, NOW - 1e9)).toBe(240_000);
  });
  it('paused: the stored remaining', () => {
    expect(remainingMs(paused, NOW + 1e9)).toBe(90_000);
  });
  it('ringing and idle: 0', () => {
    expect(remainingMs(ringing, NOW)).toBe(0);
    expect(remainingMs(idle, NOW)).toBe(0);
  });
});

describe('progress', () => {
  it('idle is 0 and ringing is 1', () => {
    expect(progress(idle, NOW)).toBe(0);
    expect(progress(ringing, NOW)).toBe(1);
  });
  it('running: elapsed fraction of the segment', () => {
    expect(progress(running, NOW)).toBeCloseTo(1 - 100_000 / 240_000);
    expect(progress(running, NOW + 100_000)).toBe(1);
    expect(progress(running, NOW - 1e9)).toBe(0);
  });
  it('paused: uses the stored remaining and segment', () => {
    expect(progress(paused, NOW)).toBeCloseTo(1 - 90_000 / 240_000);
  });
  it('+1 min segment keeps progress right', () => {
    const plusMinute = timerReducer(ringing, events.addMinute);
    expect(progress(plusMinute, NOW + 15_000)).toBeCloseTo(0.25);
  });
});

describe('restoreTimer', () => {
  it('running with endsAt in the future resumes as stored', () => {
    expect(restoreTimer(running, NOW)).toEqual({ state: running, missed: null });
  });
  it('running that ended just now rings with endedAt = endsAt', () => {
    expect(restoreTimer(running, NOW + 100_000)).toEqual({
      state: { status: 'ringing', timer: tea, endedAtMs: NOW + 100_000 },
      missed: null,
    });
  });
  it('running that ended exactly 60 min ago still rings', () => {
    const now = NOW + 100_000 + RESTORE_RING_WINDOW_MS;
    expect(restoreTimer(running, now)).toEqual({
      state: { status: 'ringing', timer: tea, endedAtMs: NOW + 100_000 },
      missed: null,
    });
  });
  it('running that ended more than 60 min ago becomes idle with a missed note', () => {
    const now = NOW + 100_000 + RESTORE_RING_WINDOW_MS + 1;
    expect(restoreTimer(running, now)).toEqual({
      state: idle,
      missed: { timer: tea, endedAtMs: NOW + 100_000 },
    });
  });
  it.each([
    ['paused', paused],
    ['ringing', ringing],
    ['idle', idle],
  ] as const)('%s is restored as stored', (_name, state) => {
    expect(restoreTimer(state, NOW + 1e12)).toEqual({ state, missed: null });
  });
});

describe('running-timer clock bound (T2)', () => {
  const seg = 240_000;
  const at = (endsAtMs: number): TimerState => ({
    status: 'running',
    timer: tea,
    endsAtMs,
    segmentMs: seg,
  });
  const rebased = at(NOW + seg);

  it('exports a 1 000 ms tolerance', () => {
    expect(CLOCK_SKEW_TOLERANCE_MS).toBe(1_000);
  });
  it('restore: endsAt = now + seg + 1000 is the same object', () => {
    const s = at(NOW + seg + 1_000);
    const r = restoreTimer(s, NOW);
    expect(r.state).toBe(s);
    expect(r.missed).toBeNull();
  });
  it.each([NOW + seg + 1_001, 8.64e15])('restore: endsAt %s is rebased to now + seg', (endsAt) => {
    const r = restoreTimer(at(endsAt), NOW);
    expect(r).toEqual({ state: rebased, missed: null });
    expect((r.state as { timer: TimerSpec }).timer).toBe(tea);
  });
  it('restore: endsAt <= now still rings or is missed, never rebased', () => {
    expect(restoreTimer(at(NOW), NOW).state.status).toBe('ringing');
    expect(restoreTimer(at(NOW - RESTORE_RING_WINDOW_MS - 1), NOW).missed).not.toBeNull();
  });
  it('restore: paused at full segment and ringing with a future endedAt are unchanged', () => {
    const p: TimerState = { status: 'paused', timer: tea, remainingMs: seg, segmentMs: seg };
    const r: TimerState = { status: 'ringing', timer: tea, endedAtMs: NOW + 1e9 };
    expect(restoreTimer(p, NOW).state).toBe(p);
    expect(restoreTimer(r, NOW).state).toBe(r);
  });
  it('tick: at endsAt - now = seg is the same object', () => {
    const s = at(NOW + seg);
    expect(timerReducer(s, { type: 'tick', now: NOW })).toBe(s);
  });
  it('tick: at seg + 1001 rebases, at now >= endsAt rings', () => {
    expect(timerReducer(at(NOW + seg + 1_001), { type: 'tick', now: NOW })).toEqual(rebased);
    expect(timerReducer(at(NOW), { type: 'tick', now: NOW }).status).toBe('ringing');
  });
});

describe('lateRingAt', () => {
  const ringAt = (endedAtMs: number): TimerState => ({ status: 'ringing', timer: tea, endedAtMs });
  it('is null for idle, running and paused', () => {
    for (const s of [idle, running, paused]) expect(lateRingAt(s, NOW + 10_000_000)).toBeNull();
  });
  it('is null on time, at the exact boundary, and for a future end', () => {
    for (const d of [0, 1000, 60_000, -5000]) expect(lateRingAt(ringAt(NOW - d), NOW)).toBeNull();
  });
  it('is set strictly above the threshold', () => {
    expect(lateRingAt(ringAt(NOW - 60_001), NOW)).toEqual({
      endedAtMs: NOW - 60_001,
      ringStartedAtMs: NOW,
    });
    const twoHours = NOW - 7_200_000;
    expect(lateRingAt(ringAt(twoHours), NOW)).toEqual({
      endedAtMs: twoHours,
      ringStartedAtMs: NOW,
    });
  });
  it('threshold exceeds the clock skew tolerance', () => {
    expect(LATE_RING_THRESHOLD_MS).toBeGreaterThan(CLOCK_SKEW_TOLERANCE_MS);
  });
});
