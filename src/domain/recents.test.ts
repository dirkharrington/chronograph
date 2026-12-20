import { describe, expect, it } from 'vitest';
import { pinsKey, recentsKey } from '../storage/keys';
import { createFakeIds } from '../test/fakes/fakeIds';
import {
  addRecent,
  clearRecents,
  deleteTimer,
  MAX_RECENTS,
  pinTimer,
  recentKey,
  recordStart,
  removeRecent,
  renameTimer,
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
  // A fixed root locale keeps the key independent of the device language (Turkish would map I to a dotless i).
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

describe('renameTimer', () => {
  const deepFreeze = <T>(value: T): T => {
    if (typeof value === 'object' && value !== null) {
      Object.values(value).forEach(deepFreeze);
      Object.freeze(value);
    }
    return value;
  };
  const pin = (id: string, label: string | null, d: number): SavedTimer => ({
    id,
    label,
    durationSeconds: d,
  });
  const lists = (pinned: SavedTimer[], recents: RecentTimer[]): RecentsLists =>
    deepFreeze({ pinned, recents });
  // The storage guards want uuids: map the short test ids to uuids before encoding.
  const uuid = (id: string): string =>
    `00000000-0000-4000-8000-${Array.from(id, (c) => c.charCodeAt(0).toString(16))
      .join('')
      .padStart(12, '0')}`;
  const guarded = (r: RecentsLists): RecentsLists => {
    const recents = r.recents.map((x) => ({ ...x, id: uuid(x.id) }));
    const pinned = r.pinned.map((x) => ({ ...x, id: uuid(x.id) }));
    return {
      recents: recentsKey.decode(recentsKey.encode(recents)) as readonly RecentTimer[],
      pinned: pinsKey.decode(pinsKey.encode(pinned)) as readonly SavedTimer[],
    };
  };
  const survives = (r: RecentsLists): void => {
    const g = guarded(r);
    expect(g.recents.map((x) => x.id)).toEqual(r.recents.map((x) => uuid(x.id)));
    expect(g.pinned.map((x) => x.id)).toEqual(r.pinned.map((x) => uuid(x.id)));
  };
  const view = (l: RecentsLists) => ({
    pinned: l.pinned.map((p) => `${p.id}:${p.label}`),
    recents: l.recents.map((r) => `${r.id}:${r.label}:${r.lastUsedAtMs}`),
  });

  it('renames a recent in place', () => {
    const l = lists([], [entry('a', 'tae', 240, 9), entry('b', 'coffee', 180, 5)]);
    const r = renameTimer(l, 'a', 'tea');
    expect(view(r)).toEqual({ pinned: [], recents: ['a:tea:9', 'b:coffee:5'] });
    expect(r.pinned).toBe(l.pinned);
  });

  it('keeps the newer recent on a collision', () => {
    const newer = lists([], [entry('a', 'tae', 240, 9), entry('b', 'tea', 240, 5)]);
    expect(view(renameTimer(newer, 'a', 'Tea')).recents).toEqual(['a:Tea:9']);
    const older = lists([], [entry('b', 'tea', 240, 9), entry('a', 'tae', 240, 5)]);
    expect(view(renameTimer(older, 'a', 'Tea')).recents).toEqual(['b:tea:9']);
  });

  it('merges a recent into a pin and leaves the pin alone', () => {
    const l = lists([pin('p', 'tea', 240)], [entry('a', 'tae', 240, 9), entry('c', 'x', 60, 1)]);
    const r = renameTimer(l, 'a', 'TEA');
    expect(view(r)).toEqual({ pinned: ['p:tea'], recents: ['c:x:1'] });
    expect(r.pinned).toBe(l.pinned);
  });

  it('renames a pin and drops the duplicates of its old and new key', () => {
    const l = lists(
      [pin('p', 'tae', 240)],
      [entry('a', 'tea', 240, 9), entry('b', 'tae', 240, 8), entry('c', 'x', 60, 1)],
    );
    const r = renameTimer(l, 'p', 'tea');
    expect(view(r)).toEqual({ pinned: ['p:tea'], recents: ['c:x:1'] });
  });

  it('keeps the recents reference when a pin rename removes nothing', () => {
    const l = lists([pin('p', 'tae', 240)], [entry('c', 'x', 60, 1)]);
    const r = renameTimer(l, 'p', 'tea');
    expect(r).not.toBe(l);
    expect(r.recents).toBe(l.recents);
    expect(view(r).pinned).toEqual(['p:tea']);
  });

  it('merges two pins: the earlier one survives', () => {
    const a = lists([pin('p', 'tea', 240), pin('q', 'tae', 240)], []);
    expect(view(renameTimer(a, 'q', 'tea')).pinned).toEqual(['p:tea']);
    const b = lists([pin('q', 'tae', 240), pin('p', 'tea', 240)], []);
    expect(view(renameTimer(b, 'q', 'tea')).pinned).toEqual(['q:tea']);
  });

  it('clears a name and merges with an unnamed card', () => {
    const l = lists([], [entry('a', 'tea', 240, 9), entry('b', null, 240, 5)]);
    expect(view(renameTimer(l, 'a', null)).recents).toEqual(['a:null:9']);
  });

  it('changes only the case of a name', () => {
    const l = lists([], [entry('z', 'x', 1, 9), entry('a', 'Tea', 240, 5), entry('y', 'y', 2, 1)]);
    expect(view(renameTimer(l, 'a', 'tea')).recents).toEqual(['z:x:9', 'a:tea:5', 'y:y:1']);
  });

  it('returns the same object when nothing changes', () => {
    const l = lists([pin('p', 'tea', 240)], [entry('h', 'tea', 240, 9), entry('a', 'tea', 180, 5)]);
    expect(renameTimer(l, 'nope', 'x')).toBe(l);
    expect(renameTimer(l, 'a', 'tea')).toBe(l);
    expect(renameTimer(l, 'p', 'tea')).toBe(l);
    expect(renameTimer(l, 'h', 'other')).toBe(l);
    expect(renameTimer(l, 'a', 'te\u202Ea')).toBe(l);
    expect(renameTimer(l, 'a', 'a'.repeat(41))).toBe(l);
    expect(renameTimer(l, 'a', '')).toBe(l);
    expect(renameTimer(l, 'a', 'coffee')).not.toBe(l);
  });

  it('refuses a recent hidden by a pin matched by key', () => {
    const l = lists([pin('p', 'tea', 240)], [entry('h', 'Tea', 240, 9)]);
    expect(renameTimer(l, 'h', 'x')).toBe(l);
  });

  it('round-trips through the storage guards (and the check can fail)', () => {
    const dup = lists([], [entry('a', 'tea', 240, 9), entry('b', 'Tea', 240, 5)]);
    expect(guarded(dup).recents).toHaveLength(1);
    expect(() => survives(dup)).toThrow();
    const cases: [RecentsLists, string, string | null][] = [
      [lists([], [entry('a', 'tae', 240, 9), entry('b', 'tea', 240, 5)]), 'a', 'Tea'],
      [lists([pin('p', 'tae', 240)], [entry('a', 'tea', 240, 9)]), 'p', 'tea'],
      [lists([pin('p', 'tea', 240), pin('q', 'tae', 240)], []), 'q', 'tea'],
    ];
    for (const [l, id, label] of cases) {
      const r = renameTimer(l, id, label);
      expect(r).not.toBe(l);
      survives(r);
    }
  });

  it('holds its invariants over 500 seeded random lists', () => {
    let seed = 12345;
    const rnd = (n: number): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) % n;
    };
    const labels = ['tea', 'Tea', 'tae', null];
    const durations = [180, 240];
    for (let i = 0; i < 500; i += 1) {
      const used = new Set<string>();
      const fresh = (): { label: string | null; d: number } => {
        for (;;) {
          const label = labels[rnd(4)] ?? null;
          const d = durations[rnd(2)] as number;
          const k = recentKey({ label, durationSeconds: d });
          if (!used.has(k)) {
            used.add(k);
            return { label, d };
          }
        }
      };
      const pins: SavedTimer[] = [];
      const recents: RecentTimer[] = [];
      const nPins = rnd(5);
      const nRecents = rnd(11);
      for (let n = 0; n < nPins + nRecents && used.size < 6; n += 1) {
        const { label, d } = fresh();
        if (n < nPins) pins.push(pin(`p${n}`, label, d));
        else recents.push(entry(`r${n}`, label, d, 1000 - n));
      }
      const l = lists(pins, recents);
      const ids = [...pins.map((p) => p.id), ...recents.map((r) => r.id)];
      if (ids.length === 0) continue;
      const id = ids[rnd(ids.length)] as string;
      const label = labels[rnd(4)] ?? null;
      const r = renameTimer(l, id, label);
      survives(r);
      expect(r.pinned.length + r.recents.length).toBeLessThanOrEqual(ids.length);
      for (const item of r.recents) {
        const before = recents.find((x) => x.id === item.id);
        expect(before?.lastUsedAtMs).toBe(item.lastUsedAtMs);
      }
      for (const item of [...r.pinned, ...r.recents]) expect(ids).toContain(item.id);
    }
  });
});

describe('clearRecents', () => {
  const pin = (id: string, label: string, seconds: number): SavedTimer => ({
    id,
    label,
    durationSeconds: seconds,
  });
  const freeze = (lists: RecentsLists): RecentsLists => {
    Object.freeze(lists.pinned);
    Object.freeze(lists.recents);
    return Object.freeze(lists);
  };

  it('empties the recents and keeps the pins by reference', () => {
    const lists = freeze({
      pinned: [pin('p1', 'rice', 900), pin('p2', 'tea', 240)],
      recents: [entry('r1', 'a', 60, 3), entry('r2', 'b', 120, 2), entry('r3', null, 180, 1)],
    });
    const next = clearRecents(lists);
    expect(next).not.toBe(lists);
    expect(next.pinned).toBe(lists.pinned);
    expect(next.recents).toEqual([]);
    expect(visibleCards(next).map((c) => c.id)).toEqual(['p1', 'p2']);
  });

  it('returns the same object when there is nothing to clear', () => {
    const withPins = freeze({ pinned: [pin('p1', 'rice', 900)], recents: [] });
    const none = freeze({ pinned: [], recents: [] });
    expect(clearRecents(withPins)).toBe(withPins);
    expect(clearRecents(none)).toBe(none);
  });

  it('clears recents hidden behind a full set of pins', () => {
    const pinned = Array.from({ length: MAX_RECENTS }, (_, i) => pin(`p${i}`, `pin${i}`, 60 + i));
    const lists = freeze({
      pinned,
      recents: [
        entry('r1', 'a', 5, 4),
        entry('r2', 'b', 6, 3),
        entry('r3', 'c', 7, 2),
        entry('r4', 'd', 8, 1),
      ],
    });
    const next = clearRecents(lists);
    expect(next.recents).toEqual([]);
    expect(visibleCards(next)).toEqual(visibleCards(lists));
  });
});
