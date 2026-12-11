import { describe, expect, it } from 'vitest';
import { createFakeIds } from '../test/fakes/fakeIds';
import { addRecent, MAX_RECENTS, recentKey, removeRecent, type RecentTimer } from './recents';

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
