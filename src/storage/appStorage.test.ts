import { describe, expect, it, vi } from 'vitest';
import type { KeyValueBackend } from '../platform/types';
import { FakeBackend, FakeStorageEvents } from '../test/fakes/fakeStorage';
import { displayKey, timersKey } from './keys';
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
    storage.remove(key);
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

describe('version gate (lazy, checked against the stored value)', () => {
  it('uses the fallback for a newer version and never overwrites or removes it', () => {
    const { backend, storage } = setup();
    const key = makeKey();
    const newer = stored(9, 2);
    backend.data.set('chronograph.settings', newer);
    expect(storage.read(key)).toBe(FALLBACK);
    storage.write(key, { n: 1 });
    storage.remove(key);
    expect(backend.data.get('chronograph.settings')).toBe(newer);
    expect(storage.status).toBe('ok');
  });

  it('protects a key that was never read', () => {
    const { backend, storage } = setup();
    const newer = stored(9, 2);
    backend.data.set('chronograph.settings', newer);
    storage.write(makeKey(), { n: 1 });
    expect(backend.data.get('chronograph.settings')).toBe(newer);
    storage.remove(makeKey());
    expect(backend.data.get('chronograph.settings')).toBe(newer);
  });

  it('caches nothing: a later supported value is overwritten without a fresh read', () => {
    const { backend, storage } = setup();
    const key = makeKey();
    backend.data.set('chronograph.settings', stored(9, 2));
    storage.read(key);
    backend.data.set('chronograph.settings', stored(4));
    storage.write(key, { n: 5 });
    expect(backend.data.get('chronograph.settings')).toBe(stored(5));
  });

  it('caches nothing: a key that is gone is writable', () => {
    const { backend, storage } = setup();
    const key = makeKey();
    backend.data.set('chronograph.settings', stored(9, 2));
    storage.read(key);
    backend.data.delete('chronograph.settings');
    storage.write(key, { n: 5 });
    expect(backend.data.get('chronograph.settings')).toBe(stored(5));
  });

  it('is checked per call: a newer value appearing after a read still blocks the write', () => {
    const { backend, storage } = setup();
    const key = makeKey();
    backend.data.set('chronograph.settings', stored(1));
    storage.read(key);
    const newer = stored(2, 3);
    backend.data.set('chronograph.settings', newer);
    storage.write(key, { n: 9 });
    expect(backend.data.get('chronograph.settings')).toBe(newer);
  });

  it('protects each key separately', () => {
    const { backend, storage } = setup();
    backend.data.set('chronograph.settings', stored(9, 2));
    storage.write(makeKey({ key: 'chronograph.recents' }), { n: 2 });
    expect(backend.data.get('chronograph.recents')).toBe(stored(2));
  });

  it.each([
    ['an older version', stored(1, 1)],
    ['the current version', stored(1, 2)],
    ['unparsable text', '{nope'],
    ['a version-less object', '{"n":1}'],
    ['a fractional version', '{"version":3.5}'],
    ['a string version', '{"version":"9"}'],
    ['a non-object', '[{"version":9}]'],
    ['null', 'null'],
  ])('overwrites and removes %s', (_name, raw) => {
    const { backend, storage } = setup();
    const key = makeKey({ currentVersion: 2, encode: (v) => ({ version: 2, n: v.n }) });
    backend.data.set('chronograph.settings', raw);
    storage.write(key, { n: 7 });
    expect(backend.data.get('chronograph.settings')).toBe(stored(7, 2));
    backend.data.set('chronograph.settings', raw);
    storage.remove(key);
    expect(backend.data.has('chronograph.settings')).toBe(false);
  });

  it('overwrites an oversize value even if it claims a newer version', () => {
    const { backend, storage } = setup();
    const huge = `{"version":9,"pad":"${'x'.repeat(65_536)}"}`;
    backend.data.set('chronograph.settings', huge);
    storage.write(makeKey(), { n: 1 });
    expect(backend.data.get('chronograph.settings')).toBe(stored(1));
    backend.data.set('chronograph.settings', huge);
    storage.remove(makeKey());
    expect(backend.data.has('chronograph.settings')).toBe(false);
  });

  it('switches to memory first when the gate read throws, then checks the map', () => {
    const { backend, storage } = setup();
    const key = makeKey();
    storage.read(key);
    backend.failReads = true;
    storage.write(key, { n: 3 });
    expect(storage.status).toBe('unavailable');
    expect(backend.data.size).toBe(0);
    expect(storage.read(key)).toEqual({ n: 3 });
  });

  it('honours a newer value in the map in memory mode', () => {
    const events = new FakeStorageEvents();
    const storage = createAppStorage({ getBackend: () => null, events });
    const key = makeKey();
    events.emit('chronograph.settings', stored(9, 2));
    storage.write(key, { n: 1 });
    storage.remove(key);
    expect(storage.read(key)).toBe(FALLBACK);
    events.emit('chronograph.settings', stored(1));
    expect(storage.read(key)).toEqual({ n: 1 });
  });
});

describe('forceRemove', () => {
  it('removes newer-version data that remove would keep', () => {
    const { backend, storage } = setup();
    const key = makeKey();
    backend.data.set('chronograph.settings', stored(9, 2));
    storage.remove(key);
    expect(backend.data.has('chronograph.settings')).toBe(true);
    storage.forceRemove(key);
    expect(backend.data.has('chronograph.settings')).toBe(false);
    expect(storage.status).toBe('ok');
  });

  it("does not notify this tab's external-change listeners", () => {
    const { backend, storage } = setup();
    const listener = vi.fn();
    storage.onExternalChange(makeKey(), listener);
    backend.data.set('chronograph.settings', stored(1));
    storage.forceRemove(makeKey());
    expect(listener).not.toHaveBeenCalled();
  });

  it('switches to memory on failure and removes the key from the map', () => {
    const { backend, storage } = setup();
    const key = makeKey();
    backend.data.set('chronograph.settings', stored(4));
    expect(storage.read(key)).toEqual({ n: 4 });
    backend.failRemoves = true;
    storage.forceRemove(key);
    expect(storage.status).toBe('unavailable');
    expect(storage.read(key)).toBe(FALLBACK);
  });

  it('removes from the map in memory mode', () => {
    const storage = createAppStorage({ getBackend: () => null, events: new FakeStorageEvents() });
    const key = makeKey();
    storage.write(key, { n: 2 });
    storage.forceRemove(key);
    expect(storage.read(key)).toBe(FALLBACK);
  });
});

describe('memory mode keeps the last-known values', () => {
  const settings = makeKey();
  const recents = makeKey({ key: 'chronograph.recents' });
  type Ctx = ReturnType<typeof setup>;

  it('decodes what was last read when a later read throws', () => {
    const { backend, storage } = setup();
    backend.data.set('chronograph.settings', stored(3));
    backend.data.set('chronograph.recents', stored(8));
    expect(storage.read(settings)).toEqual({ n: 3 });
    backend.failReads = true;
    expect(storage.read(settings)).toEqual({ n: 3 });
    expect(storage.status).toBe('unavailable');
    expect(storage.read(recents)).toBe(FALLBACK);
  });

  it('keeps the last value written when a later write fails', () => {
    const { backend, storage } = setup();
    storage.write(settings, { n: 1 });
    storage.write(recents, { n: 2 });
    backend.failWrites = true;
    storage.write(settings, { n: 5 });
    expect(storage.status).toBe('unavailable');
    expect(storage.read(settings)).toEqual({ n: 5 });
    expect(storage.read(recents)).toEqual({ n: 2 });
  });

  it('keeps a value received in a storage event', () => {
    const { backend, events, storage } = setup();
    events.emit('chronograph.recents', stored(6));
    backend.failReads = true;
    expect(storage.read(recents)).toEqual({ n: 6 });
  });

  it.each<[string, (c: Ctx) => void]>([
    ['removed by this tab', (c) => c.storage.remove(settings)],
    ['removed in another tab', (c) => c.events.emit('chronograph.settings', null)],
    ['cleared in another tab', (c) => c.events.emit(null, null)],
    ['force-removed', (c) => c.storage.forceRemove(settings)],
  ])('treats a key last seen %s as absent', (_name, act) => {
    const ctx = setup();
    ctx.backend.data.set('chronograph.settings', stored(3));
    ctx.storage.read(settings);
    act(ctx);
    ctx.backend.failReads = true;
    expect(ctx.storage.read(settings)).toBe(FALLBACK);
    expect(ctx.storage.status).toBe('unavailable');
  });

  it('a failed remove completes against the map and keeps the other keys', () => {
    const { backend, storage } = setup();
    backend.data.set('chronograph.settings', stored(3));
    backend.data.set('chronograph.recents', stored(4));
    storage.read(settings);
    storage.read(recents);
    backend.failRemoves = true;
    storage.remove(settings);
    expect(storage.status).toBe('unavailable');
    expect(storage.read(settings)).toBe(FALLBACK);
    expect(storage.read(recents)).toEqual({ n: 4 });
  });

  it('does not re-read the failing backend after the switch', () => {
    const { backend, storage } = setup();
    backend.data.set('chronograph.settings', stored(3));
    storage.read(settings);
    backend.failWrites = true;
    storage.write(recents, { n: 1 });
    backend.data.set('chronograph.settings', stored(99));
    expect(storage.read(settings)).toEqual({ n: 3 });
  });

  it('does not remember an oversize value', () => {
    const { backend, storage } = setup();
    backend.data.set('chronograph.settings', `{"version":1,"n":1,"pad":"${'x'.repeat(65_536)}"}`);
    expect(storage.read(settings)).toBe(FALLBACK);
    backend.failReads = true;
    expect(storage.read(settings)).toBe(FALLBACK);
  });
});

describe('write: encode errors', () => {
  it.each<[string, () => unknown]>([
    [
      'encode throws',
      () => {
        throw new Error('bad value');
      },
    ],
    ['JSON.stringify throws', () => ({ n: 1n })],
    ['encode returns undefined', () => undefined],
  ])('drops the write when %s, even if the backend would fail', (_name, encode) => {
    const { backend, storage } = setup();
    const key = makeKey({ encode });
    backend.data.set('chronograph.settings', stored(1));
    const listener = vi.fn();
    storage.subscribeStatus(listener);
    backend.failWrites = true;
    backend.failReads = true;
    expect(() => {
      storage.write(key, { n: 2 });
    }).not.toThrow();
    expect(storage.status).toBe('ok');
    expect(listener).not.toHaveBeenCalled();
    expect(backend.data.get('chronograph.settings')).toBe(stored(1));
  });
});

describe('listener isolation', () => {
  it('a throwing status listener does not stop the others or change the status', () => {
    const { backend, storage } = setup();
    const after = vi.fn();
    storage.subscribeStatus(() => {
      throw new Error('boom');
    });
    storage.subscribeStatus(after);
    backend.failWrites = true;
    storage.write(makeKey(), { n: 1 });
    expect(after).toHaveBeenCalledTimes(1);
    expect(storage.status).toBe('unavailable');
    expect(storage.read(makeKey())).toEqual({ n: 1 });
  });

  it('delivers chronograph.pins events and a clear (1.13.0)', () => {
    const { events, storage } = setup();
    const pins = vi.fn();
    storage.onExternalChange(makeKey({ key: 'chronograph.pins' }), pins);
    events.emit('chronograph.pins', stored(3));
    events.emit(null, null);
    expect(pins.mock.calls).toEqual([[{ n: 3 }], [FALLBACK]]);
  });

  it('leaves a newer chronograph.pins byte-identical and writes a v1 one', () => {
    const { backend, storage } = setup();
    const key = makeKey({ key: 'chronograph.pins' });
    storage.write(key, { n: 1 });
    expect(backend.data.get('chronograph.pins')).toBe(stored(1));
    backend.data.set('chronograph.pins', stored(9, 2));
    storage.write(key, { n: 2 });
    expect(backend.data.get('chronograph.pins')).toBe(stored(9, 2));
  });

  it('delivers chronograph.presets events and leaves a newer one byte-identical', () => {
    const { backend, events, storage } = setup();
    const presets = vi.fn();
    const key = makeKey({ key: 'chronograph.presets' });
    storage.onExternalChange(key, presets);
    events.emit('chronograph.presets', stored(3));
    expect(presets.mock.calls).toEqual([[{ n: 3 }]]);
    storage.write(key, { n: 1 });
    expect(backend.data.get('chronograph.presets')).toBe(stored(1));
    backend.data.set('chronograph.presets', stored(9, 2));
    storage.write(key, { n: 2 });
    expect(backend.data.get('chronograph.presets')).toBe(stored(9, 2));
  });

  it('a throwing external listener does not stop the others or later events', () => {
    const { events, storage } = setup();
    const after = vi.fn();
    storage.onExternalChange(makeKey(), () => {
      throw new Error('boom');
    });
    storage.onExternalChange(makeKey(), after);
    events.emit('chronograph.settings', stored(1));
    events.emit('chronograph.settings', stored(2));
    expect(after.mock.calls).toEqual([[{ n: 1 }], [{ n: 2 }]]);
    expect(storage.status).toBe('ok');
  });

  it('a throwing external listener does not stop delivery on a clear', () => {
    const { events, storage } = setup();
    const after = vi.fn();
    storage.onExternalChange(makeKey(), () => {
      throw new Error('boom');
    });
    storage.onExternalChange(makeKey({ key: 'chronograph.recents' }), after);
    events.emit(null, null);
    expect(after).toHaveBeenCalledExactlyOnceWith(FALLBACK);
  });

  it('a throwing decode falls back instead of throwing', () => {
    const { backend, storage } = setup();
    backend.data.set('chronograph.settings', stored(1));
    const key = makeKey({
      decode: () => {
        throw new Error('bad guard');
      },
    });
    expect(storage.read(key)).toBe(FALLBACK);
  });
});

describe('remove', () => {
  it('removes from the backend', () => {
    const { backend, storage } = setup();
    backend.data.set('chronograph.settings', stored(1));
    storage.remove(makeKey());
    expect(backend.data.has('chronograph.settings')).toBe(false);
  });

  it('switches to memory when the backend throws', () => {
    const { backend, storage } = setup();
    backend.failRemoves = true;
    storage.remove(makeKey());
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

  it('delivers the fallback when the key was removed, invalid, newer, oversize or cleared', () => {
    const { events, storage } = setup();
    const listener = vi.fn();
    storage.onExternalChange(makeKey(), listener);
    events.emit('chronograph.settings', null);
    events.emit('chronograph.settings', 'garbage');
    events.emit('chronograph.settings', stored(1, 2));
    events.emit('chronograph.settings', `{"version":1,"n":1,"pad":"${'x'.repeat(65_536)}"}`);
    events.emit(null, null);
    expect(listener).toHaveBeenCalledTimes(5);
    for (const call of listener.mock.calls) expect(call[0]).toBe(FALLBACK);
  });

  it('a clear reaches the listeners of every key', () => {
    const { events, storage } = setup();
    const a = vi.fn();
    const b = vi.fn();
    storage.onExternalChange(makeKey(), a);
    storage.onExternalChange(makeKey({ key: 'chronograph.active' }), b);
    events.emit(null, null);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('keeps firing in memory mode, and read() agrees with what listeners received', () => {
    const { backend, events, storage } = setup();
    const key = makeKey();
    const listener = vi.fn();
    storage.onExternalChange(key, listener);
    backend.failWrites = true;
    storage.write(key, { n: 1 });
    expect(storage.status).toBe('unavailable');
    events.emit('chronograph.settings', stored(7));
    expect(listener).toHaveBeenLastCalledWith({ n: 7 });
    expect(storage.read(key)).toEqual({ n: 7 });
    events.emit('chronograph.settings', null);
    expect(storage.read(key)).toBe(FALLBACK);
    events.emit('chronograph.settings', stored(8));
    events.emit(null, null);
    expect(storage.read(key)).toBe(FALLBACK);
  });

  it('records events for keys nobody listens to, and ignores foreign keys', () => {
    const events = new FakeStorageEvents();
    const storage = createAppStorage({ getBackend: () => null, events });
    events.emit('chronograph.recents', stored(5));
    events.emit('somebody.else', stored(6));
    expect(storage.read(makeKey({ key: 'chronograph.recents' }))).toEqual({ n: 5 });
    expect(storage.read(makeKey({ key: 'chronograph.settings' }))).toBe(FALLBACK);
  });

  it('registers one subscription and unsubscribes listeners', () => {
    const { events, storage } = setup();
    const listener = vi.fn();
    const off = storage.onExternalChange(makeKey(), listener);
    expect(events.listenerCount).toBe(1);
    off();
    events.emit('chronograph.settings', stored(1));
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('status', () => {
  it('fires once however many operations fail', () => {
    const { backend, storage } = setup();
    const listener = vi.fn();
    storage.subscribeStatus(listener);
    backend.failWrites = true;
    backend.failReads = true;
    backend.failRemoves = true;
    storage.write(makeKey(), { n: 1 });
    storage.read(makeKey());
    storage.remove(makeKey());
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('typing', () => {
  it('remove and forceRemove accept typed keys without a cast (PersistedKey<T> is invariant)', () => {
    const { storage } = setup();
    storage.remove(makeKey());
    storage.forceRemove(makeKey());
  });
});

describe('chronograph.display (1.12.0)', () => {
  const dkey = (): PersistedKey<Counter> => makeKey({ key: 'chronograph.display' });

  it('delivers storage events for the display key and the null-key fallback', () => {
    const { events, storage } = setup();
    const listener = vi.fn();
    storage.onExternalChange(displayKey, listener);
    events.emit(
      'chronograph.display',
      JSON.stringify({ version: 1, progressDirection: 'drain', rotation: null }),
    );
    expect(listener).toHaveBeenLastCalledWith({ progressDirection: 'drain', rotation: null });
    events.emit(null, null);
    expect(listener).toHaveBeenLastCalledWith({ progressDirection: 'fill', rotation: null });
  });

  it('ignores a storage event for a key it does not own', () => {
    const { events, storage } = setup();
    const listener = vi.fn();
    storage.onExternalChange(displayKey, listener);
    events.emit('chronograph.other', '{}');
    expect(listener).not.toHaveBeenCalled();
  });

  it('refuses to write over a newer display version, but writes over v1', () => {
    const { backend, storage } = setup();
    const v2 = JSON.stringify({ version: 2, progressDirection: 'fill', rotation: null });
    backend.data.set('chronograph.display', v2);
    storage.write(displayKey, { progressDirection: 'drain', rotation: null });
    expect(backend.data.get('chronograph.display')).toBe(v2);
    backend.data.set(
      'chronograph.display',
      JSON.stringify({ version: 1, progressDirection: 'fill', rotation: null }),
    );
    storage.write(displayKey, { progressDirection: 'drain', rotation: null });
    expect(JSON.parse(backend.data.get('chronograph.display') ?? '')).toEqual({
      version: 1,
      progressDirection: 'drain',
      rotation: null,
    });
    expect(dkey().key).toBe('chronograph.display');
  });
});

describe('ownedByNewer and chronograph.timers (2.0.0)', () => {
  const oneTimer = [
    {
      id: '6f1c2d4e-8a9b-4c3d-9e2f-1a2b3c4d5e6f',
      state: {
        status: 'running' as const,
        timer: { label: 'tea', durationSeconds: 240 },
        endsAtMs: 5000,
        segmentMs: 240_000,
      },
    },
  ];

  it('is true for a stored version 2 and write stays a no-op there (positive control)', () => {
    const { backend, storage } = setup();
    const v2 = '{"version":2,"items":[]}';
    backend.data.set('chronograph.timers', v2);
    expect(storage.ownedByNewer(timersKey)).toBe(true);
    storage.write(timersKey, oneTimer);
    storage.remove(timersKey);
    expect(backend.data.get('chronograph.timers')).toBe(v2);
    expect(storage.read(timersKey)).toEqual([]);
  });

  it.each<[string, string | null]>([
    ['absent', null],
    ['version 1', '{"version":1,"items":[]}'],
    ['oversize', `{"version":2,"pad":"${'x'.repeat(70_000)}"}`],
    ['unparsable', '{"version":2,'],
    ['version-less', '{"items":[]}'],
  ])('is false for %s', (_name, raw) => {
    const { backend, storage } = setup();
    if (raw !== null) backend.data.set('chronograph.timers', raw);
    expect(storage.ownedByNewer(timersKey)).toBe(false);
  });

  it('in memory mode follows the last value seen, from a write or a storage event', () => {
    const events = new FakeStorageEvents();
    const memory = createAppStorage({ getBackend: () => null, events });
    expect(memory.ownedByNewer(timersKey)).toBe(false);
    memory.write(timersKey, oneTimer);
    expect(memory.ownedByNewer(timersKey)).toBe(false);
    events.emit('chronograph.timers', '{"version":2}');
    expect(memory.ownedByNewer(timersKey)).toBe(true);
    events.emit('chronograph.timers', null);
    expect(memory.ownedByNewer(timersKey)).toBe(false);
  });

  it('drops the write of an empty set (the encoder throws) and keeps what was stored', () => {
    const { backend, storage } = setup();
    storage.write(timersKey, oneTimer);
    const before = backend.data.get('chronograph.timers');
    expect(before).toBeDefined();
    storage.write(timersKey, []);
    expect(backend.data.get('chronograph.timers')).toBe(before);
    expect(storage.status).toBe('ok');
  });

  it('delivers a storage event for chronograph.timers, and [] for a null-key event', () => {
    const { events, storage } = setup();
    const listener = vi.fn();
    storage.onExternalChange(timersKey, listener);
    events.emit('chronograph.timers', JSON.stringify(timersKey.encode(oneTimer)));
    expect(listener).toHaveBeenLastCalledWith(oneTimer);
    events.emit(null, null);
    expect(listener).toHaveBeenLastCalledWith([]);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
