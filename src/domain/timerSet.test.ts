import { describe, expect, it } from 'vitest';
import { timersKey } from '../storage/keys';
import {
  CLOCK_SKEW_TOLERANCE_MS,
  RESTORE_RING_WINDOW_MS,
  type ActiveTimerState,
  type TimerSpec,
} from './timerMachine';
import {
  addTimer,
  leadTimer,
  legacyTimerId,
  MAX_TIMERS,
  mergeTimers,
  nextDeadline,
  restoreTimers,
  ringingTimers,
  tickTimers,
  timerNames,
  updateTimer,
  type ActiveTimer,
  type TimerSet,
} from './timerSet';

const spec = (label: string | null = null, durationSeconds = 60): TimerSpec => ({
  label,
  durationSeconds,
});
const running = (
  endsAtMs: number,
  label: string | null = null,
  durationSeconds = 60,
): ActiveTimerState => ({
  status: 'running',
  timer: spec(label, durationSeconds),
  endsAtMs,
  segmentMs: durationSeconds * 1000,
});
const paused = (
  remainingMs: number,
  label: string | null = null,
  durationSeconds = 60,
): ActiveTimerState => ({
  status: 'paused',
  timer: spec(label, durationSeconds),
  remainingMs,
  segmentMs: durationSeconds * 1000,
});
const ringing = (endedAtMs: number, label: string | null = null): ActiveTimerState => ({
  status: 'ringing',
  timer: spec(label),
  endedAtMs,
});
const item = (id: string, state: ActiveTimerState): ActiveTimer => ({ id, state });

describe('addTimer (check 1)', () => {
  it('appends a running timer', () => {
    const set = addTimer([item('a', paused(1000))], 'b', spec('tea', 30), 5000);
    expect(set).toHaveLength(2);
    expect(set[1]).toEqual({
      id: 'b',
      state: { status: 'running', timer: spec('tea', 30), endsAtMs: 35000, segmentMs: 30000 },
    });
  });

  it('grows 3 items to 4 (positive control) but returns the same set at 4', () => {
    const three = [item('a', paused(1)), item('b', paused(1)), item('c', paused(1))];
    const four = addTimer(three, 'd', spec(), 0);
    expect(four).toHaveLength(MAX_TIMERS);
    expect(addTimer(four, 'e', spec(), 0)).toBe(four);
  });

  it('returns the same set for a present id', () => {
    const set = addTimer([], 'a', spec(), 0);
    expect(addTimer(set, 'a', spec('x'), 9)).toBe(set);
  });
});

describe('updateTimer (check 2)', () => {
  const set: TimerSet = [
    item('a', running(10_000)),
    item('b', running(20_000)),
    item('c', running(30_000)),
  ];

  it('stop removes only that item and keeps the other references', () => {
    const next = updateTimer(set, 'b', { type: 'stop' });
    expect(next).toHaveLength(2);
    expect(next[0]).toBe(set[0]);
    expect(next[1]).toBe(set[2]);
  });

  it('an unknown id returns the same set', () => {
    expect(updateTimer(set, 'zzz', { type: 'stop' })).toBe(set);
  });

  it('an ignored event returns the same set', () => {
    expect(updateTimer(set, 'a', { type: 'resume', now: 0 })).toBe(set);
  });

  it('pause on item 2 of 3 changes only item 2', () => {
    const next = updateTimer(set, 'b', { type: 'pause', now: 5000 });
    expect(next[0]).toBe(set[0]);
    expect(next[2]).toBe(set[2]);
    expect(next[1]).toEqual({ id: 'b', state: paused(15_000) });
  });
});

describe('tickTimers (check 3)', () => {
  it('rings two ended items, each with its own endedAtMs', () => {
    const set = [item('a', running(1000)), item('b', running(2000)), item('c', running(40_000))];
    const next = tickTimers(set, 5000);
    expect(next[0]!.state).toEqual(expect.objectContaining({ status: 'ringing', endedAtMs: 1000 }));
    expect(next[1]!.state).toEqual(expect.objectContaining({ status: 'ringing', endedAtMs: 2000 }));
    expect(next[2]).toBe(set[2]);
  });

  it('returns the same set when nothing changes', () => {
    const set = [item('a', running(30_000)), item('b', paused(5)), item('c', ringing(1))];
    expect(tickTimers(set, 1000)).toBe(set);
    expect(tickTimers([], 1000)).toEqual([]);
  });

  it('rebases a far-future item alone', () => {
    const far = item('f', running(10_000_000_000));
    const near = item('n', running(40_000));
    const next = tickTimers([near, far], 0);
    expect(next[0]).toBe(near);
    expect(next[1]!.state).toEqual(expect.objectContaining({ endsAtMs: 60_000 }));
    expect(CLOCK_SKEW_TOLERANCE_MS).toBeGreaterThan(0);
  });
});

describe('restoreTimers (check 4)', () => {
  const now = 10_000_000;
  const set: TimerSet = [
    item('win', running(now - 1000)),
    item('old', running(now - RESTORE_RING_WINDOW_MS - 1)),
    item('run', running(now + 5000)),
  ];

  it('gives 2 timers and 1 missed entry with its id', () => {
    const { timers, missed } = restoreTimers(set, now);
    expect(timers.map((t) => t.id)).toEqual(['win', 'run']);
    expect(timers[0]!.state.status).toBe('ringing');
    expect(timers[1]).toBe(set[2]);
    expect(missed).toEqual([
      { id: 'old', timer: spec(), endedAtMs: now - RESTORE_RING_WINDOW_MS - 1 },
    ]);
  });

  it('a held id comes back ringing and missed is empty (control: without heldIds it is missed)', () => {
    const held = restoreTimers(set, now, new Set(['old']));
    expect(held.missed).toEqual([]);
    expect(held.timers.map((t) => t.id)).toEqual(['win', 'old', 'run']);
    expect(held.timers[1]!.state).toEqual({
      status: 'ringing',
      timer: spec(),
      endedAtMs: now - RESTORE_RING_WINDOW_MS - 1,
    });
    expect(restoreTimers(set, now).missed).toHaveLength(1);
  });

  it('returns the same set when nothing changes', () => {
    const still = [item('p', paused(1)), item('r', ringing(1)), item('u', running(now + 1000))];
    const result = restoreTimers(still, now);
    expect(result.timers).toBe(still);
    expect(result.missed).toEqual([]);
  });

  it('rebases a far-future running item', () => {
    const { timers } = restoreTimers([item('f', running(now * 1000))], now);
    expect(timers[0]!.state).toEqual(expect.objectContaining({ endsAtMs: now + 60_000 }));
  });
});

describe('mergeTimers (check 5)', () => {
  const held: TimerSet = [
    item('a', running(1000, 'x')),
    item('b', paused(5)),
    item('c', ringing(9)),
  ];

  it('returns held when every item is value-equal', () => {
    const incoming = held.map((h) => ({ id: h.id, state: { ...h.state } }));
    expect(mergeTimers(held, incoming)).toBe(held);
  });

  it('one changed field gives a new item (positive control) and keeps the rest', () => {
    const changed = { id: 'a', state: running(1001, 'x') };
    const incoming = [changed, { ...held[1]! }, { id: 'c', state: { ...held[2]!.state } }];
    const merged = mergeTimers(held, incoming);
    expect(merged).not.toBe(held);
    expect(merged[0]).toBe(changed);
    expect(merged[1]).toBe(held[1]);
    expect(merged[2]).toBe(held[2]);
  });

  it('treats a differing status, label, duration, remaining or end as a change', () => {
    const variants: ActiveTimerState[] = [
      paused(1000),
      running(1000, 'y'),
      running(1000, 'x', 30),
      running(1000, 'x', 60),
    ];
    const merged = mergeTimers(
      [item('a', running(1000, 'x'))],
      variants.map((state) => item('a', state)).slice(0, 3),
    );
    expect(merged[0]!.state).toEqual(variants[0]);
    expect(mergeTimers([item('a', paused(1))], [item('a', paused(2))])[0]!.state).toEqual(
      paused(2),
    );
    expect(mergeTimers([item('a', ringing(1))], [item('a', ringing(2))])[0]!.state).toEqual(
      ringing(2),
    );
  });

  it('handles added, removed and unknown ids', () => {
    const added = mergeTimers(held, [...held, item('d', paused(1))]);
    expect(added).toHaveLength(4);
    expect(added[0]).toBe(held[0]);
    expect(mergeTimers(held, held.slice(0, 2))).toHaveLength(2);
    expect(mergeTimers([], held)).toEqual(held);
    expect(mergeTimers(held, [])).toEqual([]);
  });
});

describe('legacyTimerId (check 6)', () => {
  const uuidShape = /^[0-9a-f]{8}-0000-4000-8000-[0-9a-f]{12}$/;

  it('is equal for a running state and the ringing state it becomes, and lower-case UUID-shaped', () => {
    const run = legacyTimerId(running(123_456_789, 'tea'));
    expect(legacyTimerId(ringing(123_456_789, 'tea'))).toBe(run);
    expect(legacyTimerId({ ...ringing(123_456_789, 'tea'), timer: spec('tea') })).toBe(run);
    expect(run).toMatch(uuidShape);
    expect(run.charAt(14)).toBe('4');
    expect(run.charAt(19)).toBe('8');
    expect(run).toBe(run.toLowerCase());
  });

  it('differs for different ends', () => {
    expect(legacyTimerId(running(1000, 'tea'))).not.toBe(legacyTimerId(running(2000, 'tea')));
  });

  it('paused states: same remaining with a different duration or label differ; same duration and label are equal', () => {
    const base = legacyTimerId(paused(5000, 'tea', 60));
    expect(legacyTimerId(paused(5000, 'tea', 90))).not.toBe(base);
    expect(legacyTimerId(paused(5000, 'rice', 60))).not.toBe(base);
    expect(legacyTimerId(paused(5000, null, 60))).not.toBe(base);
    expect(legacyTimerId(paused(5000, 'tea', 60))).toBe(base);
    expect(base).toMatch(uuidShape);
  });

  it('a paused and a running timer with equal numbers differ (kind)', () => {
    expect(legacyTimerId(paused(5000))).not.toBe(legacyTimerId(running(5000)));
  });

  it('never throws on odd numbers and stays UUID-shaped', () => {
    for (const n of [-5, 0.5, 2 ** 50, NaN, Infinity]) {
      expect(legacyTimerId(running(n))).toMatch(uuidShape);
    }
    expect(legacyTimerId(running(-5))).not.toBe(legacyTimerId(running(5)));
    expect(legacyTimerId(running(2 ** 48 + 7))).toBe(legacyTimerId(running(7)));
  });
});

describe('leadTimer, ringingTimers, nextDeadline (check 7)', () => {
  it('leadTimer prefers ringing, then running, then paused, with ties to the earlier item', () => {
    const cases: [string, TimerSet, string | null][] = [
      ['empty', [], null],
      ['ringing beats running', [item('r', running(1)), item('g', ringing(500))], 'g'],
      ['earlier ended ring', [item('a', ringing(900)), item('b', ringing(100))], 'b'],
      ['ring tie takes earlier', [item('a', ringing(100)), item('b', ringing(100))], 'a'],
      [
        'earliest end',
        [item('a', running(900)), item('b', running(100)), item('c', paused(1))],
        'b',
      ],
      ['running tie takes earlier', [item('a', running(100)), item('b', running(100))], 'a'],
      ['running beats paused', [item('p', paused(1)), item('r', running(10_000))], 'r'],
      ['least left', [item('a', paused(900)), item('b', paused(100))], 'b'],
      ['paused tie takes earlier', [item('a', paused(5)), item('b', paused(5))], 'a'],
      ['paused after ringing in list', [item('p', paused(1)), item('g', ringing(1_000_000))], 'g'],
    ];
    for (const [, set, id] of cases) expect(leadTimer(set)?.id ?? null).toBe(id);
  });

  it('leadTimer keeps the extra fields of the item type', () => {
    const lead = leadTimer([{ id: 'a', state: paused(1), extra: 7 }]);
    expect(lead?.extra).toBe(7);
  });

  it('ringingTimers sorts by endedAtMs with ties in set order, and skips others', () => {
    const set = [
      item('a', ringing(300)),
      item('p', paused(1)),
      item('b', ringing(100)),
      item('c', ringing(300)),
      item('d', ringing(100)),
    ];
    expect(ringingTimers(set).map((t) => t.id)).toEqual(['b', 'd', 'a', 'c']);
    expect(ringingTimers([item('p', paused(1))])).toEqual([]);
  });

  it('nextDeadline is the smallest end among running items, else null', () => {
    expect(nextDeadline([])).toBeNull();
    expect(nextDeadline([item('p', paused(1)), item('r', ringing(1))])).toBeNull();
    expect(
      nextDeadline([
        item('a', running(500)),
        item('b', running(200)),
        item('c', running(200)),
        item('d', running(900)),
      ]),
    ).toBe(200);
  });
});

describe('timerNames (check 8)', () => {
  it('numbers repeated names case-insensitively', () => {
    const set = [
      item('1', running(1, 'tea')),
      item('2', running(1, 'Tea')),
      item('3', running(1)),
      item('4', running(1)),
    ];
    expect([...timerNames(set).values()]).toEqual(['tea', 'Tea (2)', 'Timer', 'Timer (2)']);
  });

  it('stopping the first tea renames the second tea', () => {
    const set = [item('1', running(1, 'tea')), item('2', running(1, 'Tea'))];
    expect(timerNames(updateTimer(set, '1', { type: 'stop' })).get('2')).toBe('Tea');
  });

  it('gives a third repeat (3) and never collides with a label that looks numbered', () => {
    const set = [
      item('1', running(1, 'a')),
      item('2', running(1, 'a')),
      item('3', running(1, 'A')),
      item('4', running(1, 'a (2)')),
    ];
    const names = [...timerNames(set).values()];
    expect(names.slice(0, 3)).toEqual(['a', 'a (2)', 'A (3)']);
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(4);
  });
});

describe('property: random action sequences (check 9)', () => {
  function rng(seed: number): () => number {
    let s = seed;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 2 ** 32;
    };
  }

  /** The B16a guard is the shape check: every set the reducers produce must be accepted by timersKey. */
  function acceptedByGuard(set: TimerSet): boolean {
    if (set.length === 0) return true;
    const items = set.map((t, i) => ({
      id: `1000000${String(i)}-1e2f-4a3b-8c9d-0e1f2a3b4c5d`,
      state: t.state,
    }));
    return timersKey.decode(JSON.parse(JSON.stringify(timersKey.encode(items)))) !== null;
  }

  it('keeps at most 4 unique, well-formed items over 200 sequences', () => {
    for (let seq = 0; seq < 200; seq++) {
      const random = rng(seq + 1);
      let set: TimerSet = [];
      let now = 1_000_000;
      let nextId = 0;
      for (let step = 0; step < 40; step++) {
        now += Math.floor(random() * 90_000);
        const pick = Math.floor(random() * 9);
        const target =
          set.length > 0 && random() < 0.9 ? set[Math.floor(random() * set.length)]!.id : 'unknown';
        if (pick === 0)
          set = addTimer(
            set,
            `id-${nextId++}`,
            spec(random() < 0.5 ? 'tea' : null, 1 + Math.floor(random() * 600)),
            now,
          );
        else if (pick === 1) set = tickTimers(set, now);
        else if (pick === 2) set = updateTimer(set, target, { type: 'pause', now });
        else if (pick === 3) set = updateTimer(set, target, { type: 'resume', now });
        else if (pick === 4) set = updateTimer(set, target, { type: 'stop' });
        else if (pick === 5) set = updateTimer(set, target, { type: 'addMinute', now });
        else if (pick === 6)
          set = updateTimer(set, target, { type: 'adjust', deltaMs: 60_000, now });
        else if (pick === 7) set = restoreTimers(set, now).timers;
        else
          set = mergeTimers(
            set,
            set.map((t) => ({ ...t })),
          );
        expect(set.length).toBeLessThanOrEqual(MAX_TIMERS);
        expect(new Set(set.map((t) => t.id)).size).toBe(set.length);
        expect(acceptedByGuard(set)).toBe(true);
      }
    }
  });
});
