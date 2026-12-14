import { describe, expect, it } from 'vitest';
import { createFakeIds } from '../test/fakes/fakeIds';
import {
  addRecent,
  deleteTimer,
  MAX_RECENTS,
  pinTimer,
  recentKey,
  recordStart,
  removeRecent,
  unpinTimer,
  visibleCards,
  type RecentsLists,
  type RecentTimer,
  type SavedTimer,
} from './recents';

const entry = (
  id: string,
  label: string | null,
  durationSeconds: number,
  lastUsedAtMs: number,
): RecentTimer => ({
  id,
  label,
  durationSeconds,
  lastUsedAtMs,
});

describe('recentKey', () => {
  it('lower-cases the label and joins the duration', () => {
    expect(recentKey({ label: 'Tea', durationSeconds: 240 })).toBe('tea|240');
    expect(recentKey({ label: null, durationSeconds: 90 })).toBe('|90');
  });
  it('lower-cases with the root locale', () => {
    expect(recentKey({ label: 'Iİ', durationSeconds: 1 })).toBe(
      'Iİ'.toLocaleLowerCase('und') + '|1',
    );
  });
});

describe('addRecent', () => {
  it('adds a new entry at the front with a fresh id', () => {
    const newId = createFakeIds();
    const list = addRecent(
      [entry('a', 'eggs', 90, 1)],
      { label: 'tea', durationSeconds: 240 },
      5,
      newId,
    );
    expect(list).toEqual([entry('id-1', 'tea', 240, 5), entry('a', 'eggs', 90, 1)]);
  });

  it('starts a list from empty', () => {
    expect(addRecent([], { label: null, durationSeconds: 60 }, 7, createFakeIds())).toEqual([
      entry('id-1', null, 60, 7),
    ]);
  });

  it('merges on the key: keeps the id, takes the new casing and time, moves to front', () => {
    const newId = createFakeIds();
    const start = [entry('a', 'eggs', 90, 3), entry('b', 'tea', 240, 2), entry('c', null, 60, 1)];
    const list = addRecent(start, { label: 'TEA', durationSeconds: 240 }, 9, newId);
    expect(list).toEqual([
      entry('b', 'TEA', 240, 9),
      entry('a', 'eggs', 90, 3),
      entry('c', null, 60, 1),
    ]);
    expect(newId()).toBe('id-1');
  });

  it('does not merge a different duration or a null label with a text label', () => {
    const start = [entry('a', 'tea', 240, 1)];
    expect(
      addRecent(start, { label: 'tea', durationSeconds: 300 }, 2, createFakeIds()),
    ).toHaveLength(2);
    expect(
      addRecent(start, { label: null, durationSeconds: 240 }, 2, createFakeIds()),
    ).toHaveLength(2);
  });

  it('caps the list at MAX_RECENTS, dropping the oldest', () => {
    const full = Array.from({ length: MAX_RECENTS }, (_v, i) =>
      entry(`e${i}`, `t${i}`, i + 1, 100 - i),
    );
    const list = addRecent(full, { label: 'new', durationSeconds: 5 }, 200, createFakeIds());
    expect(list).toHaveLength(MAX_RECENTS);
    expect(list[0]?.label).toBe('new');
    expect(list.at(-1)?.id).toBe('e8');
  });

  it('does not grow when merging into a full list', () => {
    const full = Array.from({ length: MAX_RECENTS }, (_v, i) =>
      entry(`e${i}`, `t${i}`, i + 1, 100 - i),
    );
    const list = addRecent(full, { label: 't9', durationSeconds: 10 }, 200, createFakeIds());
    expect(list).toHaveLength(MAX_RECENTS);
    expect(list[0]?.id).toBe('e9');
  });

  it('does not mutate its input', () => {
    const start = Object.freeze([entry('a', 'tea', 240, 1)]);
    expect(() =>
      addRecent(start, { label: 'x', durationSeconds: 1 }, 2, createFakeIds()),
    ).not.toThrow();
    expect(start).toHaveLength(1);
  });
});

describe('removeRecent', () => {
  it('removes by id', () => {
    const start = [entry('a', 'x', 1, 2), entry('b', 'y', 2, 1)];
    expect(removeRecent(start, 'a')).toEqual([entry('b', 'y', 2, 1)]);
  });
  it('returns the same list when the id is unknown', () => {
    const start = [entry('a', 'x', 1, 2)];
    expect(removeRecent(start, 'zzz')).toBe(start);
  });
});

describe('pinned timers (B4)', () => {
  const saved = (id: string, label: string | null, durationSeconds: number): SavedTimer => ({
    id,
    label,
    durationSeconds,
  });
  const lists = (pinned: readonly SavedTimer[], recents: readonly RecentTimer[]): RecentsLists => ({
    pinned: Object.freeze([...pinned]),
    recents: Object.freeze([...recents]),
  });
  const many = (n: number, from = 0): RecentTimer[] =>
    Array.from({ length: n }, (_, i) => entry(`r${String(i)}`, null, 100 + i, 1000 - from - i));
  const pins = (n: number): SavedTimer[] =>
    Array.from({ length: n }, (_, i) => saved(`p${String(i)}`, null, 500 + i));

  it('visibleCards puts pins first and cuts recents to the free places', () => {
    const cards = visibleCards(lists(pins(3), many(10)));
    expect(cards).toHaveLength(10);
    expect(cards.slice(0, 3).map((c) => [c.id, c.pinned])).toEqual([
      ['p0', true],
      ['p1', true],
      ['p2', true],
    ]);
    expect(cards.slice(3).map((c) => c.id)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6']);
    expect(cards.slice(3).every((c) => !c.pinned)).toBe(true);
    expect(visibleCards(lists(pins(10), many(3))).map((c) => c.id)).toEqual(
      pins(10).map((p) => p.id),
    );
  });

  it('visibleCards hides recents matching a pin by id or merge key', () => {
    const p = [saved('p', 'tea', 240)];
    const hidden = visibleCards(
      lists(p, [entry('x', 'Tea', 240, 5), entry('p', null, 9, 4), entry('y', null, 60, 3)]),
    );
    expect(hidden.map((c) => c.id)).toEqual(['p', 'y']);
    const shown = visibleCards(lists(p, [entry('x', 'Tea', 241, 5)]));
    expect(shown.map((c) => c.id)).toEqual(['p', 'x']);
  });

  describe('recordStart', () => {
    it('leaves a pinned timer alone when nothing duplicates it', () => {
      const l = lists([saved('p', 'tea', 240)], many(2));
      expect(recordStart(l, { label: 'Tea', durationSeconds: 240 }, 9, createFakeIds())).toBe(l);
    });
    it('removes an older-tab duplicate and keeps the pinned reference', () => {
      const l = lists(
        [saved('p', 'tea', 240)],
        [entry('x', 'Tea', 240, 5), entry('y', null, 1, 4)],
      );
      const next = recordStart(l, { label: 'tea', durationSeconds: 240 }, 9, createFakeIds());
      expect(next).not.toBe(l);
      expect(next.pinned).toBe(l.pinned);
      expect(next.recents.map((r) => r.id)).toEqual(['y']);
    });
    it('adds an unpinned spec as addRecent does, clearing pin matches', () => {
      const l = lists([saved('p', 'tea', 240)], [entry('x', 'tea', 240, 5)]);
      const next = recordStart(l, { label: 'new', durationSeconds: 30 }, 9, createFakeIds());
      expect(next.pinned).toBe(l.pinned);
      expect(next.recents).toEqual([entry('id-1', 'new', 30, 9)]);
    });
  });

  describe('pinTimer', () => {
    it('appends last with the saved fields only and leaves recents', () => {
      const l = lists([saved('p', null, 60)], [entry('a', 'tea', 240, 5), entry('b', null, 9, 4)]);
      const next = pinTimer(l, 'a');
      expect(next.pinned).toEqual([saved('p', null, 60), saved('a', 'tea', 240)]);
      expect(Object.keys(next.pinned[1] ?? {})).toEqual(['id', 'label', 'durationSeconds']);
      expect(next.recents.map((r) => r.id)).toEqual(['b']);
    });
    it('also drops a recents entry with the same merge key', () => {
      const l = lists([], [entry('a', 'tea', 240, 5), entry('b', 'Tea', 240, 4)]);
      expect(pinTimer(l, 'a').recents).toEqual([]);
    });
    it('is a no-op when full, unknown, already pinned or hidden by a pin', () => {
      const full = lists(pins(10), many(2));
      expect(pinTimer(full, 'r0')).toBe(full);
      const l = lists([saved('p', 'tea', 240)], [entry('x', 'Tea', 240, 5)]);
      expect(pinTimer(l, 'nope')).toBe(l);
      expect(pinTimer(l, 'p')).toBe(l);
      expect(pinTimer(l, 'x')).toBe(l);
      expect(pinTimer(lists(pins(9), many(1)), 'r0')).not.toBe(l);
    });
  });

  describe('unpinTimer', () => {
    it('puts the timer first in recents with the clock time and its id', () => {
      const l = lists([saved('p', 'tea', 240), saved('q', null, 60)], many(2));
      const next = unpinTimer(l, 'p', 77);
      expect(next.pinned).toEqual([saved('q', null, 60)]);
      expect(next.recents[0]).toEqual(entry('p', 'tea', 240, 77));
      expect(visibleCards(next).map((c) => c.id)).toEqual(['q', 'p', 'r0', 'r1']);
    });
    it('drops the oldest at 10 and any duplicate of the timer', () => {
      const l = lists([saved('p', 'tea', 240)], [...many(9), entry('d', 'Tea', 240, 1)]);
      expect(unpinTimer(l, 'p', 5).recents.map((r) => r.id)).toEqual([
        'p',
        ...many(9).map((r) => r.id),
      ]);
      const full = unpinTimer(lists([saved('p', null, 7)], many(10)), 'p', 5);
      expect(full.recents).toHaveLength(10);
      expect(full.recents.at(-1)?.id).toBe('r8');
    });
    it('is a no-op for an unknown id', () => {
      const l = lists([], many(1));
      expect(unpinTimer(l, 'zzz', 1)).toBe(l);
    });
  });

  describe('deleteTimer', () => {
    it('removes a pin and every recents entry with its merge key, keeping the other list', () => {
      const l = lists(
        [saved('p', 'tea', 240)],
        [entry('x', 'Tea', 240, 5), entry('y', null, 1, 4)],
      );
      const next = deleteTimer(l, 'p');
      expect(next.pinned).toEqual([]);
      expect(next.recents.map((r) => r.id)).toEqual(['y']);
    });
    it('keeps the recents reference when a pinned delete finds no duplicate', () => {
      const l = lists([saved('p', 'tea', 240)], many(1));
      expect(deleteTimer(l, 'p').recents).toBe(l.recents);
    });
    it('deletes a recent like removeRecent, keeping pinned', () => {
      const l = lists(pins(1), many(2));
      const next = deleteTimer(l, 'r0');
      expect(next.pinned).toBe(l.pinned);
      expect(next.recents.map((r) => r.id)).toEqual(['r1']);
    });
    it('is a no-op for an unknown id', () => {
      const l = lists(pins(1), many(1));
      expect(deleteTimer(l, 'zzz')).toBe(l);
    });
  });
});
