import { describe, expect, it, vi } from 'vitest';
import type { KeyValueBackend } from '../platform/types';
import { FakeBackend, FakeStorageEvents } from '../test/fakes/fakeStorage';
import { createAppStorage, type PersistedKey } from './appStorage';

interface Counter {
  readonly n: number;
}

const FALLBACK: Counter = { n: -1 };

function decodeCounter(value: unknown): Counter | null {
  if (typeof value !== 'object' || value === null) return null;
  const n = (value as { n?: unknown }).n;
  return typeof n === 'number' ? { n } : null;
}

function makeKey(overrides: Partial<PersistedKey<Counter>> = {}): PersistedKey<Counter> {
  return {
    key: 'chronograph.settings',
    currentVersion: 1,
    migrations: {},
    decode: decodeCounter,
    encode: (value) => ({ version: 1, n: value.n }),
    fallback: FALLBACK,
    ...overrides,
  };
}

function setup() {
  const backend = new FakeBackend();
  const events = new FakeStorageEvents();
  const storage = createAppStorage({ getBackend: () => backend, events });
  return { backend, events, storage };
}

const stored = (n: number, version = 1) => JSON.stringify({ version, n });

describe('availability probe', () => {
  it('is ok, leaves no probe key behind, and uses the backend', () => {
    const { backend, storage } = setup();
    expect(storage.status).toBe('ok');
    expect(backend.data.has('chronograph.probe')).toBe(false);
    storage.write(makeKey(), { n: 3 });
    expect(backend.data.get('chronograph.settings')).toBe(stored(3));
  });

  it('writes the probe value "1" before removing it', () => {
    const setItem = vi.fn();
    const removeItem = vi.fn();
    const backend: KeyValueBackend = { getItem: () => null, setItem, removeItem };
    createAppStorage({ getBackend: () => backend, events: new FakeStorageEvents() });
    expect(setItem).toHaveBeenCalledWith('chronograph.probe', '1');
    expect(removeItem).toHaveBeenCalledWith('chronograph.probe');
  });

  it('is unavailable when getBackend throws (SecurityError)', () => {
    const storage = createAppStorage({
      getBackend: () => {
        throw new DOMException('denied', 'SecurityError');
      },
      events: new FakeStorageEvents(),
    });
    expect(storage.status).toBe('unavailable');
  });

  it('is unavailable when getBackend returns null', () => {
    const storage = createAppStorage({ getBackend: () => null, events: new FakeStorageEvents() });
    expect(storage.status).toBe('unavailable');
  });

  it('is unavailable when the probe write fails', () => {
    const backend = new FakeBackend();
    backend.failWrites = true;
    const storage = createAppStorage({
      getBackend: () => backend,
      events: new FakeStorageEvents(),
    });
    expect(storage.status).toBe('unavailable');
  });

  it('works in memory when unavailable', () => {
    const storage = createAppStorage({ getBackend: () => null, events: new FakeStorageEvents() });
    const key = makeKey();
    expect(storage.read(key)).toBe(FALLBACK);
    storage.write(key, { n: 5 });
    expect(storage.read(key)).toEqual({ n: 5 });
    storage.remove(key as PersistedKey<unknown>);
    expect(storage.read(key)).toBe(FALLBACK);
  });
});

describe('read pipeline', () => {
  it('returns the fallback when the key is absent', () => {
    expect(setup().storage.read(makeKey())).toBe(FALLBACK);
  });

  it('decodes a valid payload into a new object', () => {
    const { backend, storage } = setup();
    backend.data.set('chronograph.settings', stored(7));
    expect(storage.read(makeKey())).toEqual({ n: 7 });
  });

  it('accepts a payload of exactly 65 536 characters', () => {
    const { backend, storage } = setup();
    const base = stored(7);
    const padded = base.slice(0, -1) + ',"pad":"' + 'x'.repeat(65_536 - base.length - 9) + '"}';
    expect(padded.length).toBe(65_536);
    backend.data.set('chronograph.settings', padded);
    expect(storage.read(makeKey())).toEqual({ n: 7 });
  });

  it('discards a payload over 65 536 characters without parsing it', () => {
    const { backend, storage } = setup();
    const parse = vi.spyOn(JSON, 'parse');
    backend.data.set('chronograph.settings', ' '.repeat(65_537) + stored(7));
    expect(storage.read(makeKey())).toBe(FALLBACK);
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
  });

  it.each([
    ['unparsable text', '{nope'],
    ['a number', '5'],
    ['null', 'null'],
    ['an array', '[1]'],
    ['no version', '{"n":1}'],
    ['a string version', '{"version":"1","n":1}'],
    ['a fractional version', '{"version":1.5,"n":1}'],
    ['version 0 with no migration', '{"version":0,"n":1}'],
    ['a payload the guard rejects', '{"version":1,"n":"x"}'],
  ])('falls back on %s', (_name, raw) => {
    const { backend, storage } = setup();
    backend.data.set('chronograph.settings', raw);
    expect(storage.read(makeKey())).toBe(FALLBACK);
  });

  it('falls back and switches to memory when the backend read throws', () => {
    const { backend, storage } = setup();
    backend.failReads = true;
    expect(storage.read(makeKey())).toBe(FALLBACK);
    expect(storage.status).toBe('unavailable');
  });
});

describe('version gate', () => {
  it('uses the fallback for a newer version and never overwrites or removes it', () => {
    const { backend, storage } = setup();
    const key = makeKey();
    const newer = stored(9, 2);
    backend.data.set('chronograph.settings', newer);
    expect(storage.read(key)).toBe(FALLBACK);
    storage.write(key, { n: 1 });
    storage.remove(key as PersistedKey<unknown>);
    expect(backend.data.get('chronograph.settings')).toBe(newer);
    expect(storage.status).toBe('ok');
  });

  it('lifts the protection once the key holds a supported payload again', () => {
    const { backend, storage } = setup();
    const key = makeKey();
    backend.data.set('chronograph.settings', stored(9, 2));
    storage.read(key);
    backend.data.set('chronograph.settings', stored(4));
    expect(storage.read(key)).toEqual({ n: 4 });
    storage.write(key, { n: 5 });
    expect(backend.data.get('chronograph.settings')).toBe(stored(5));
  });

  it('lifts the protection once the key is gone', () => {
    const { backend, storage } = setup();
    const key = makeKey();
    backend.data.set('chronograph.settings', stored(9, 2));
    storage.read(key);
    backend.data.delete('chronograph.settings');
    storage.read(key);
    storage.write(key, { n: 5 });
    expect(backend.data.get('chronograph.settings')).toBe(stored(5));
  });

  it('protects each key separately', () => {
    const { backend, storage } = setup();
    const settings = makeKey();
    const recents = makeKey({ key: 'chronograph.recents' });
    backend.data.set('chronograph.settings', stored(9, 2));
    storage.read(settings);
    storage.write(recents, { n: 2 });
    expect(backend.data.get('chronograph.recents')).toBe(stored(2));
  });
});

describe('migrations loop', () => {
  const v3Key = makeKey({
    currentVersion: 3,
    migrations: {
      1: (old) => ({ ...(old as object), version: 2, n: (old as Counter).n + 10 }),
      2: (old) => ({ ...(old as object), version: 3, n: (old as Counter).n * 2 }),
    },
    encode: (value) => ({ version: 3, n: value.n }),
  });

  it('applies vN -> vN+1 in order from the stored version', () => {
    const { backend, storage } = setup();
    backend.data.set('chronograph.settings', stored(1, 1));
    expect(storage.read(v3Key)).toEqual({ n: 22 });
    backend.data.set('chronograph.settings', stored(1, 2));
    expect(storage.read(v3Key)).toEqual({ n: 2 });
  });

  it('does not migrate a payload already at the current version', () => {
    const { backend, storage } = setup();
    backend.data.set('chronograph.settings', stored(1, 3));
    expect(storage.read(v3Key)).toEqual({ n: 1 });
  });

  it('falls back when a migration step is missing', () => {
    const { backend, storage } = setup();
    const gap = makeKey({ currentVersion: 3, migrations: { 2: (old) => old } });
    backend.data.set('chronograph.settings', stored(1, 1));
    expect(storage.read(gap)).toBe(FALLBACK);
  });

  it('falls back when a migration throws', () => {
    const { backend, storage } = setup();
    const broken = makeKey({
      currentVersion: 2,
      migrations: {
        1: () => {
          throw new Error('bad data');
        },
      },
    });
    backend.data.set('chronograph.settings', stored(1, 1));
    expect(storage.read(broken)).toBe(FALLBACK);
  });

  it('falls back when the migrated value fails the guard', () => {
    const { backend, storage } = setup();
    const lossy = makeKey({ currentVersion: 2, migrations: { 1: () => ({ version: 2 }) } });
    backend.data.set('chronograph.settings', stored(1, 1));
    expect(storage.read(lossy)).toBe(FALLBACK);
  });
});

describe('write', () => {
  it('stores JSON of the encoded value', () => {
    const { backend, storage } = setup();
    storage.write(makeKey(), { n: 8 });
    expect(JSON.parse(backend.data.get('chronograph.settings') ?? '')).toEqual({
      version: 1,
      n: 8,
    });
  });

  it('falls back to memory on failure, flips status once, and still serves the value', () => {
    const { backend, storage } = setup();
    const key = makeKey();
    const listener = vi.fn();
    storage.subscribeStatus(listener);
    backend.failWrites = true;
    storage.write(key, { n: 1 });
    expect(storage.status).toBe('unavailable');
    expect(storage.read(key)).toEqual({ n: 1 });
    storage.write(key, { n: 2 });
    expect(storage.read(key)).toEqual({ n: 2 });
    expect(backend.data.size).toBe(0);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('stops notifying after unsubscribe', () => {
    const { backend, storage } = setup();
    const listener = vi.fn();
    const off = storage.subscribeStatus(listener);
    off();
    backend.failWrites = true;
    storage.write(makeKey(), { n: 1 });
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('remove', () => {
  it('removes from the backend', () => {
    const { backend, storage } = setup();
    backend.data.set('chronograph.settings', stored(1));
    storage.remove(makeKey() as PersistedKey<unknown>);
    expect(backend.data.has('chronograph.settings')).toBe(false);
  });

  it('switches to memory when the backend throws', () => {
    const { backend, storage } = setup();
    backend.failRemoves = true;
    storage.remove(makeKey() as PersistedKey<unknown>);
    expect(storage.status).toBe('unavailable');
  });
});

describe('storage events', () => {
  it('delivers the decoded value for its own key only', () => {
    const { events, storage } = setup();
    const listener = vi.fn();
    storage.onExternalChange(makeKey(), listener);
    events.emit('chronograph.recents', stored(1));
    events.emit('somebody.else', stored(1));
    expect(listener).not.toHaveBeenCalled();
    events.emit('chronograph.settings', stored(6));
    expect(listener).toHaveBeenCalledExactlyOnceWith({ n: 6 });
  });

  it('delivers the fallback when the key was removed, invalid, or storage was cleared', () => {
    const { events, storage } = setup();
    const listener = vi.fn();
    storage.onExternalChange(makeKey(), listener);
    events.emit('chronograph.settings', null);
    events.emit('chronograph.settings', 'garbage');
    events.emit(null, null);
    expect(listener).toHaveBeenCalledTimes(3);
    for (const call of listener.mock.calls) expect(call[0]).toBe(FALLBACK);
  });

  it('write-protects a key another tab upgraded', () => {
    const { backend, events, storage } = setup();
    const key = makeKey();
    storage.onExternalChange(key, vi.fn());
    events.emit('chronograph.settings', stored(1, 2));
    storage.write(key, { n: 1 });
    expect(backend.data.has('chronograph.settings')).toBe(false);
  });

  it('unsubscribes', () => {
    const { events, storage } = setup();
    const listener = vi.fn();
    const off = storage.onExternalChange(makeKey(), listener);
    expect(events.listenerCount).toBe(1);
    off();
    expect(events.listenerCount).toBe(0);
    events.emit('chronograph.settings', stored(1));
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('typing', () => {
  it('remove accepts a typed key (contract: PersistedKey<unknown>)', () => {
    const { storage } = setup();
    // PersistedKey<T> is invariant in T (encode), so typed keys need this cast: contract note.
    storage.remove(makeKey() as PersistedKey<unknown>);
  });
});
