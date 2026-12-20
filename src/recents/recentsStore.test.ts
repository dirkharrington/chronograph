import { describe, expect, it, vi } from 'vitest';
import { addRecent } from '../domain/recents';
import { createAppStorage } from '../storage/appStorage';
import { recentsKey } from '../storage/keys';
import { FakeClock } from '../test/fakes/fakeClock';
import { createFakeIds } from '../test/fakes/fakeIds';
import { FakeBackend, FakeStorageEvents } from '../test/fakes/fakeStorage';
import { FakeVisibility } from '../test/fakes/fakeVisibility';
import { createRecentsStore } from './recentsStore';

// Any well-formed UUID: recentsKey.decode rejects ids that do not match the UUID pattern.
const ID = '6f1c2d4e-8a9b-4c3d-9e2f-1a2b3c4d5e6f';

function setup(initial?: string, pins?: string) {
  const backend = new FakeBackend();
  if (initial !== undefined) backend.data.set('chronograph.recents', initial);
  if (pins !== undefined) backend.data.set('chronograph.pins', pins);
  const events = new FakeStorageEvents();
  const storage = createAppStorage({ getBackend: () => backend, events });
  const clock = new FakeClock(1000);
  const visibility = new FakeVisibility();
  const store = createRecentsStore({ storage, clock, newId: createFakeIds(), visibility });
  return { backend, events, storage, clock, store, visibility };
}

const payload = (items: unknown[]) => JSON.stringify({ version: 1, items });

describe('createRecentsStore', () => {
  it('starts empty and loads what is stored', () => {
    expect(setup().store.getSnapshot()).toEqual([]);
    const { store } = setup(
      payload([{ id: ID, label: 'tea', durationSeconds: 240, lastUsedAtMs: 5 }]),
    );
    expect(store.getSnapshot()).toHaveLength(1);
  });

  it('starts empty when the stored value is invalid', () => {
    expect(setup('{nope').store.getSnapshot()).toEqual([]);
  });

  it('add records the spec with the clock time, persists it and notifies', () => {
    const { backend, store } = setup();
    const listener = vi.fn();
    store.subscribe(listener);
    store.add({ label: 'tea', durationSeconds: 240 });
    expect(store.getSnapshot()).toEqual([
      { id: 'id-1', label: 'tea', durationSeconds: 240, pinned: false },
    ]);
    expect(JSON.parse(backend.data.get('chronograph.recents') ?? '')).toEqual({
      version: 1,
      items: [{ id: 'id-1', label: 'tea', durationSeconds: 240, lastUsedAtMs: 1000 }],
    });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('merges a repeat start and moves it to the front', () => {
    const { clock, store } = setup();
    store.add({ label: 'tea', durationSeconds: 240 });
    store.add({ label: 'eggs', durationSeconds: 90 });
    clock.advance(500);
    store.add({ label: 'Tea', durationSeconds: 240 });
    expect(store.getSnapshot().map((i) => [i.id, i.label])).toEqual([
      ['id-1', 'Tea'],
      ['id-2', 'eggs'],
    ]);
  });

  it('keeps the snapshot referentially stable until something changes', () => {
    const { store } = setup();
    const a = store.getSnapshot();
    expect(store.getSnapshot()).toBe(a);
    store.add({ label: null, durationSeconds: 60 });
    expect(store.getSnapshot()).not.toBe(a);
  });

  it('remove deletes by id, persists and notifies; an unknown id does nothing', () => {
    const { backend, store } = setup();
    store.add({ label: 'tea', durationSeconds: 240 });
    const listener = vi.fn();
    store.subscribe(listener);
    store.remove('nope');
    expect(listener).not.toHaveBeenCalled();
    store.remove('id-1');
    expect(store.getSnapshot()).toEqual([]);
    expect(JSON.parse(backend.data.get('chronograph.recents') ?? '')).toEqual({
      version: 1,
      items: [],
    });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('unsubscribe stops notifications', () => {
    const { store } = setup();
    const listener = vi.fn();
    store.subscribe(listener)();
    store.add({ label: null, durationSeconds: 5 });
    expect(listener).not.toHaveBeenCalled();
  });

  it('follows another tab without writing the change back', () => {
    const { backend, events, store } = setup();
    const listener = vi.fn();
    store.subscribe(listener);
    const other = payload([{ id: ID, label: 'tea', durationSeconds: 240, lastUsedAtMs: 5 }]);
    events.emit('chronograph.recents', other);
    expect(store.getSnapshot()).toEqual([
      { id: ID, label: 'tea', durationSeconds: 240, pinned: false },
    ]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(backend.data.has('chronograph.recents')).toBe(false);
    events.emit('chronograph.recents', null);
    expect(store.getSnapshot()).toEqual([]);
  });

  it('keeps working when storage is unavailable', () => {
    const storage = createAppStorage({ getBackend: () => null, events: new FakeStorageEvents() });
    const store = createRecentsStore({ storage, clock: new FakeClock(1), newId: createFakeIds() });
    store.add({ label: 'tea', durationSeconds: 240 });
    expect(store.getSnapshot()).toHaveLength(1);
  });
});

describe('createRecentsStore with pins (B4)', () => {
  const ID2 = '0b6a7c8d-1e2f-4a3b-8c9d-0e1f2a3b4c5d';
  const ID3 = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5e';
  const recent = (id: string, label: string | null, d: number, at: number) => ({
    id,
    label,
    durationSeconds: d,
    lastUsedAtMs: at,
  });
  const pinsPayload = (items: unknown[]) => JSON.stringify({ version: 1, items });
  const seeded = () =>
    setup(
      payload([recent(ID, 'tea', 240, 9), recent(ID2, null, 90, 8)]),
      pinsPayload([{ id: ID3, label: 'eggs', durationSeconds: 300 }]),
    );
  /** Names of the keys written, in order. */
  function writes(storage: ReturnType<typeof setup>['storage']) {
    const spy = vi.spyOn(storage, 'write');
    return () => spy.mock.calls.map(([key]) => key.key);
  }

  it('an existing user: only recents stored gives unpinned cards and writes nothing at boot', () => {
    const { backend, store } = setup(payload([recent(ID, 'tea', 240, 9)]));
    expect(store.getSnapshot()).toEqual([
      { id: ID, label: 'tea', durationSeconds: 240, pinned: false },
    ]);
    expect(backend.data.has('chronograph.pins')).toBe(false);
  });

  it('shows pins first', () => {
    expect(
      seeded()
        .store.getSnapshot()
        .map((c) => [c.id, c.pinned]),
    ).toEqual([
      [ID3, true],
      [ID, false],
      [ID2, false],
    ]);
  });

  it('pin writes pins then recents and leaves recents valid for older tabs', () => {
    const { backend, storage, store } = seeded();
    const keys = writes(storage);
    expect(store.pin(ID)).toBe(true);
    expect(keys()).toEqual(['chronograph.pins', 'chronograph.recents']);
    expect(store.getSnapshot().map((c) => c.id)).toEqual([ID3, ID, ID2]);
    expect(store.getSnapshot()[1]?.pinned).toBe(true);
    expect(JSON.parse(backend.data.get('chronograph.recents') ?? '')).toEqual({
      version: 1,
      items: [recent(ID2, null, 90, 8)],
    });
    expect(store.pin(ID)).toBe(false);
    expect(store.pin('nope')).toBe(false);
  });

  it('unpin writes recents then pins and shows the card first among the unpinned', () => {
    const { storage, store } = seeded();
    const keys = writes(storage);
    expect(store.unpin(ID3)).toBe(true);
    expect(keys()).toEqual(['chronograph.recents', 'chronograph.pins']);
    expect(store.getSnapshot().map((c) => [c.id, c.pinned])).toEqual([
      [ID3, false],
      [ID, false],
      [ID2, false],
    ]);
    expect(store.unpin(ID3)).toBe(false);
  });

  it('deleting a pinned card writes recents (if changed) then pins; no duplicate means pins only', () => {
    const { backend, storage, store } = setup(
      payload([recent(ID, 'Eggs', 300, 9)]),
      pinsPayload([{ id: ID3, label: 'eggs', durationSeconds: 300 }]),
    );
    const keys = writes(storage);
    store.remove(ID3);
    expect(keys()).toEqual(['chronograph.recents', 'chronograph.pins']);
    expect(store.getSnapshot()).toEqual([]);
    expect(JSON.parse(backend.data.get('chronograph.recents') ?? '')).toEqual({
      version: 1,
      items: [],
    });

    const again = seeded();
    const keys2 = writes(again.storage);
    again.store.remove(ID3);
    expect(keys2()).toEqual(['chronograph.pins']);
  });

  it('add writes only recents for an unpinned spec and nothing for a pinned one', () => {
    const { storage, store } = seeded();
    const keys = writes(storage);
    store.add({ label: 'Eggs', durationSeconds: 300 });
    expect(keys()).toEqual([]);
    expect(store.getSnapshot()[0]).toMatchObject({ id: ID3, label: 'eggs', pinned: true });
    store.add({ label: 'new', durationSeconds: 5 });
    expect(keys()).toEqual(['chronograph.recents']);
  });

  it('an older tab filling recents never touches the pins', () => {
    const { backend, storage, store } = seeded();
    store.pin(ID);
    const pinsRaw = backend.data.get('chronograph.pins');
    const recentsRaw = backend.data.get('chronograph.recents');
    let list = storage.read(recentsKey);
    for (let i = 0; i < 11; i += 1) {
      list = addRecent(
        list,
        { label: `n${String(i)}`, durationSeconds: 10 + i },
        100 + i,
        () => `${String(10_000_000 + i)}-1e2f-4a3b-8c9d-0e1f2a3b4c5d`,
      );
    }
    storage.write(recentsKey, list);
    expect(backend.data.get('chronograph.recents')).not.toBe(recentsRaw);
    expect(backend.data.get('chronograph.pins')).toBe(pinsRaw);
    const fresh = createRecentsStore({ storage, clock: new FakeClock(1), newId: createFakeIds() });
    expect(
      fresh
        .getSnapshot()
        .slice(0, 2)
        .map((c) => c.pinned),
    ).toEqual([true, true]);
    expect(fresh.getSnapshot()).toHaveLength(10);
  });

  it('a second store adopts both keys without writing, never losing the card in between', () => {
    const first = seeded();
    const second = createRecentsStore({
      storage: first.storage,
      clock: first.clock,
      newId: createFakeIds(),
    });
    const spy = vi.spyOn(first.storage, 'write');
    const listener = vi.fn();
    second.subscribe(listener);
    first.store.pin(ID);
    // between the two key events the card appears once: pins event first, recents event second
    first.events.emit('chronograph.pins', first.backend.data.get('chronograph.pins') ?? null);
    expect(second.getSnapshot().filter((c) => c.id === ID)).toHaveLength(1);
    first.events.emit('chronograph.recents', first.backend.data.get('chronograph.recents') ?? null);
    expect(second.getSnapshot().filter((c) => c.id === ID)).toHaveLength(1);
    expect(second.getSnapshot()[1]?.pinned).toBe(true);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(spy).toHaveBeenCalledTimes(2); // only the first store's own writes
    first.events.emit('chronograph.pins', null);
    expect(second.getSnapshot().every((c) => !c.pinned)).toBe(true);
  });

  it('keeps the snapshot stable until a list changes', () => {
    const { store } = seeded();
    const a = store.getSnapshot();
    expect(store.getSnapshot()).toBe(a);
    store.pin(ID);
    expect(store.getSnapshot()).not.toBe(a);
  });
});

describe('createRecentsStore rename (B10)', () => {
  const A = '6f1c2d4e-8a9b-4c3d-9e2f-1a2b3c4d5e6f';
  const B = '0b6a7c8d-1e2f-4a3b-8c9d-0e1f2a3b4c5d';
  const P = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5e';
  const recent = (id: string, label: string | null, d: number, at: number) => ({
    id,
    label,
    durationSeconds: d,
    lastUsedAtMs: at,
  });
  const pinsPayload = (items: unknown[]) => JSON.stringify({ version: 1, items });
  const seeded = () =>
    setup(
      payload([recent(A, 'tae', 240, 9), recent(B, 'tea', 240, 8)]),
      pinsPayload([{ id: P, label: 'eggs', durationSeconds: 300 }]),
    );
  const keysWritten = (storage: ReturnType<typeof setup>['storage']) => {
    const spy = vi.spyOn(storage, 'write');
    return () => spy.mock.calls.map(([key]) => key.key);
  };
  const stored = (backend: FakeBackend, key: string): unknown =>
    JSON.parse(backend.data.get(key) ?? 'null');

  it('renames a recent in place, writing only recents, and keeps recents valid', () => {
    const { backend, storage, store } = seeded();
    const keys = keysWritten(storage);
    const before = store.getSnapshot();
    expect(store.rename(B, 'Tea2')).toBe(true);
    expect(keys()).toEqual(['chronograph.recents']);
    expect(store.getSnapshot()).not.toBe(before);
    expect(store.getSnapshot().map((c) => c.label)).toEqual(['eggs', 'tae', 'Tea2']);
    expect(recentsKey.decode(stored(backend, 'chronograph.recents'))).toEqual([
      recent(A, 'tae', 240, 9),
      recent(B, 'Tea2', 240, 8),
    ]);
  });

  it('writes recents then pins when a pin rename removes a recent, and pins only otherwise', () => {
    const merged = setup(
      payload([recent(A, 'tea', 300, 9)]),
      pinsPayload([{ id: P, label: 'eggs', durationSeconds: 300 }]),
    );
    const keys = keysWritten(merged.storage);
    expect(merged.store.rename(P, 'tea')).toBe(true);
    expect(keys()).toEqual(['chronograph.recents', 'chronograph.pins']);
    expect(merged.store.getSnapshot().map((c) => [c.id, c.label])).toEqual([[P, 'tea']]);

    const plain = seeded();
    const keys2 = keysWritten(plain.storage);
    expect(plain.store.rename(P, 'omelette')).toBe(true);
    expect(keys2()).toEqual(['chronograph.pins']);
  });

  it('returns false and writes nothing for the same label or an unknown id', () => {
    const { storage, store } = seeded();
    const keys = keysWritten(storage);
    const before = store.getSnapshot();
    expect(store.rename(A, 'tae')).toBe(false);
    expect(store.rename('nope', 'x')).toBe(false);
    expect(keys()).toEqual([]);
    expect(store.getSnapshot()).toBe(before);
  });

  it('another store adopts both events without writing, and shows no duplicate in between', () => {
    const first = setup(
      payload([recent(A, 'tea', 300, 9)]),
      pinsPayload([{ id: P, label: 'eggs', durationSeconds: 300 }]),
    );
    const second = createRecentsStore({
      storage: createAppStorage({ getBackend: () => first.backend, events: first.events }),
      clock: new FakeClock(1),
      newId: createFakeIds(),
    });
    const writeSpy = vi.spyOn(first.backend, 'setItem');
    first.store.rename(P, 'tea');
    writeSpy.mockClear();
    const recentsRaw = first.backend.data.get('chronograph.recents') ?? null;
    const pinsRaw = first.backend.data.get('chronograph.pins') ?? null;
    first.events.emit('chronograph.recents', recentsRaw);
    // after only the first event: the pin keeps its old name and no two cards share a merge key
    expect(second.getSnapshot().map((c) => c.label)).toEqual(['eggs']);
    first.events.emit('chronograph.pins', pinsRaw);
    expect(second.getSnapshot().map((c) => c.label)).toEqual(['tea']);
    expect(writeSpy).not.toHaveBeenCalled();
  });
});

describe('createRecentsStore wake re-read (B12b)', () => {
  const ID2 = '7a1c2d4e-8a9b-4c3d-9e2f-1a2b3c4d5e6f';
  const recent = (id: string, label: string, lastUsedAtMs = 5) => ({
    id,
    label,
    durationSeconds: 240,
    lastUsedAtMs,
  });
  const pin = (id: string, label: string) => ({ id, label, durationSeconds: 60 });

  it('adopts a list changed without a storage event, notifies once and never writes', () => {
    const { backend, store, storage, visibility } = setup(payload([recent(ID, 'tea')]));
    const write = vi.spyOn(storage, 'write');
    const remove = vi.spyOn(storage, 'remove');
    const listener = vi.fn();
    store.subscribe(listener);
    backend.data.set('chronograph.recents', payload([recent(ID2, 'coffee')]));
    expect(store.getSnapshot()[0]?.label).toBe('tea');
    visibility.wake();
    expect(store.getSnapshot().map((c) => c.label)).toEqual(['coffee']);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(write).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('adopts new pins only and keeps the recents list reference', () => {
    const { backend, store, visibility } = setup(payload([recent(ID, 'tea')]));
    backend.data.set('chronograph.pins', payload([pin(ID2, 'rice')]));
    visibility.wake();
    expect(store.getSnapshot().map((c) => c.label)).toEqual(['rice', 'tea']);
  });

  it('keeps the snapshot and notifies nobody when nothing changed', () => {
    const { store, visibility } = setup(payload([recent(ID, 'tea')]), payload([pin(ID2, 'rice')]));
    const before = store.getSnapshot();
    const listener = vi.fn();
    store.subscribe(listener);
    visibility.wake();
    expect(store.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it.each([
    ['label', { ...recent(ID, 'coffee') }],
    ['time', { ...recent(ID, 'tea', 9) }],
    ['id', { ...recent(ID2, 'tea') }],
    ['duration', { ...recent(ID, 'tea'), durationSeconds: 300 }],
  ])('adopts a recents item that differs in %s', (_name, changed) => {
    const { backend, store, visibility } = setup(payload([recent(ID, 'tea')]));
    const before = store.getSnapshot();
    backend.data.set('chronograph.recents', payload([changed]));
    visibility.wake();
    expect(store.getSnapshot()).not.toBe(before);
  });

  it('shows the pins only after the recents key was removed', () => {
    const { backend, store, visibility } = setup(
      payload([recent(ID, 'tea')]),
      payload([pin(ID2, 'rice')]),
    );
    backend.data.delete('chronograph.recents');
    visibility.wake();
    expect(store.getSnapshot().map((c) => c.label)).toEqual(['rice']);
  });

  it('adopts [] for invalid or newer-version values and writes nothing', () => {
    const { backend, store, storage, visibility } = setup(payload([recent(ID, 'tea')]));
    const write = vi.spyOn(storage, 'write');
    backend.data.set('chronograph.recents', '{nope');
    visibility.wake();
    expect(store.getSnapshot()).toEqual([]);
    backend.data.set('chronograph.recents', JSON.stringify({ version: 2, items: [] }));
    visibility.wake();
    expect(store.getSnapshot()).toEqual([]);
    expect(write).not.toHaveBeenCalled();
  });

  it('works without a visibility source', () => {
    const { storage, clock } = setup();
    const store = createRecentsStore({ storage, clock, newId: createFakeIds() });
    expect(store.getSnapshot()).toEqual([]);
  });
});

describe('createRecentsStore clear (B12c)', () => {
  const ID2 = '7a1c2d4e-8a9b-4c3d-9e2f-1a2b3c4d5e6f';
  const rec = (id: string, label: string, n = 5) => ({
    id,
    label,
    durationSeconds: 240 + n,
    lastUsedAtMs: n,
  });
  const pinned = (id: string, label: string, n = 1) => ({ id, label, durationSeconds: 60 + n });
  const pinsRaw = payload([pinned(ID2, 'rice')]);

  it('removes the recents key, keeps the pins byte-identical and never writes', () => {
    const { backend, store, storage } = setup(
      payload([rec(ID, 'tea'), rec(ID.replace('6', '5'), 'x', 4)]),
      pinsRaw,
    );
    const write = vi.spyOn(storage, 'write');
    const remove = vi.spyOn(storage, 'remove');
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.canClear()).toBe(true);
    expect(store.clear()).toBe(true);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(recentsKey);
    expect(write).not.toHaveBeenCalled();
    expect(backend.data.has('chronograph.recents')).toBe(false);
    expect(backend.data.get('chronograph.pins')).toBe(pinsRaw);
    expect(store.getSnapshot().map((c) => c.label)).toEqual(['rice']);
    expect(store.canClear()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('a second clear returns false and calls nothing', () => {
    const { store, storage } = setup(payload([rec(ID, 'tea')]));
    const remove = vi.spyOn(storage, 'remove');
    expect(store.clear()).toBe(true);
    remove.mockClear();
    expect(store.clear()).toBe(false);
    expect(remove).not.toHaveBeenCalled();
  });

  it('can clear recents hidden behind 10 pins, and a fresh store reads []', () => {
    const pins = Array.from({ length: 10 }, (_, i) =>
      pinned(`00000000-0000-4000-8000-00000000000${i}`, `p${i}`, i),
    );
    const { backend, store, storage, clock } = setup(
      payload([rec(ID, 'tea'), rec(ID2, 'x', 4)]),
      payload(pins),
    );
    expect(store.getSnapshot()).toHaveLength(10);
    expect(store.canClear()).toBe(true);
    expect(store.clear()).toBe(true);
    const fresh = createRecentsStore({ storage, clock, newId: createFakeIds() });
    expect(fresh.canClear()).toBe(false);
    expect(fresh.getSnapshot()).toHaveLength(10);
    expect(backend.data.has('chronograph.recents')).toBe(false);
  });

  it('leaves chronograph.active untouched', () => {
    const { backend, store } = setup(payload([rec(ID, 'tea')]));
    backend.data.set('chronograph.active', 'raw-active');
    store.clear();
    expect(backend.data.get('chronograph.active')).toBe('raw-active');
  });

  it('another store on the same backend adopts the removal and writes nothing', () => {
    const { backend, events, storage, clock, store } = setup(payload([rec(ID, 'tea')]), pinsRaw);
    const other = createRecentsStore({ storage, clock, newId: createFakeIds() });
    const write = vi.spyOn(storage, 'write');
    store.clear();
    events.emit('chronograph.recents', null);
    expect(other.getSnapshot().map((c) => c.label)).toEqual(['rice']);
    expect(other.canClear()).toBe(false);
    expect(write).not.toHaveBeenCalled();
    expect(backend.data.has('chronograph.recents')).toBe(false);
  });

  it('offers nothing when a newer version owns the key', () => {
    const raw = JSON.stringify({ version: 2, items: [] });
    const { backend, store } = setup(raw);
    expect(store.canClear()).toBe(false);
    expect(store.clear()).toBe(false);
    expect(backend.data.get('chronograph.recents')).toBe(raw);
  });
});
