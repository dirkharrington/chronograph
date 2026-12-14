import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PRESETS } from '../domain/presets';
import { createAppStorage } from '../storage/appStorage';
import { presetsKey } from '../storage/keys';
import { FakeBackend, FakeStorageEvents } from '../test/fakes/fakeStorage';
import { createPresetsStore } from './presetsStore';

function setup(seed?: string) {
  const backend = new FakeBackend();
  const events = new FakeStorageEvents();
  if (seed !== undefined) backend.data.set('chronograph.presets', seed);
  const storage = createAppStorage({ getBackend: () => backend, events });
  const write = vi.spyOn(storage, 'write');
  let n = 0;
  const store = createPresetsStore({
    storage,
    newId: () => `30000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  });
  return { backend, events, storage, write, store };
}

const names = (items: readonly { label: string | null; durationSeconds: number }[]) =>
  items.map((i) => `${i.label ?? ''}|${String(i.durationSeconds)}`);

describe('presetsStore', () => {
  it('reads the built-ins with no stored key and writes nothing at boot', () => {
    const { store, write, backend } = setup();
    expect(store.getSnapshot().items).toBe(DEFAULT_PRESETS);
    expect(store.getSnapshot().isDefault).toBe(true);
    expect(write).not.toHaveBeenCalled();
    expect(backend.data.has('chronograph.presets')).toBe(false);
  });

  it('adds with one write, appending last, and notifies', () => {
    const { store, write, backend } = setup();
    const listener = vi.fn();
    const off = store.subscribe(listener);
    expect(store.add({ label: 'tea', durationSeconds: 240 })).toBeNull();
    expect(write).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().isDefault).toBe(false);
    expect(names(store.getSnapshot().items).at(-1)).toBe('tea|240');
    expect(store.getSnapshot().items).toHaveLength(6);
    expect(backend.data.get('chronograph.presets')).toContain('"tea"');
    off();
    store.remove(store.getSnapshot().items[0]?.id ?? '');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('writes nothing for a duplicate or when full (the add above is the positive control)', () => {
    const { store, write } = setup();
    expect(store.add({ label: null, durationSeconds: 60 })).toBe('duplicate');
    expect(write).not.toHaveBeenCalled();
    store.add({ label: 'a', durationSeconds: 5 });
    store.add({ label: 'b', durationSeconds: 5 });
    store.add({ label: 'c', durationSeconds: 5 });
    expect(write).toHaveBeenCalledTimes(3);
    expect(store.add({ label: 'd', durationSeconds: 5 })).toBe('full');
    expect(write).toHaveBeenCalledTimes(3);
  });

  it('edits in place and refuses a duplicate', () => {
    const { store, write } = setup();
    const id = store.getSnapshot().items[4]?.id ?? '';
    expect(store.edit(id, { label: 'focus', durationSeconds: 3000 })).toBeNull();
    expect(names(store.getSnapshot().items)).toEqual(['|60', '|180', '|300', '|600', 'focus|3000']);
    write.mockClear();
    expect(store.edit(id, { label: null, durationSeconds: 60 })).toBe('duplicate');
    expect(write).not.toHaveBeenCalled();
  });

  it('removes one, ignores an unknown id, and allows removing all', () => {
    const { store, write, storage } = setup();
    store.remove('nope');
    expect(write).not.toHaveBeenCalled();
    for (const item of [...store.getSnapshot().items]) store.remove(item.id);
    expect(store.getSnapshot().items).toEqual([]);
    expect(storage.read(presetsKey)).toEqual([]);
    expect(store.getSnapshot().isDefault).toBe(false);
  });

  it('restoreDefaults removes the key and is a no-op while default', () => {
    const { store, backend, storage } = setup();
    const remove = vi.spyOn(storage, 'remove');
    store.restoreDefaults();
    expect(remove).not.toHaveBeenCalled();
    store.add({ label: 'tea', durationSeconds: 240 });
    expect(backend.data.has('chronograph.presets')).toBe(true);
    const listener = vi.fn();
    store.subscribe(listener);
    store.restoreDefaults();
    expect(backend.data.has('chronograph.presets')).toBe(false);
    expect(store.getSnapshot().isDefault).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('a second store on the same backend adopts an event without writing', () => {
    const { store, events, write, backend, storage } = setup();
    const other = createPresetsStore({ storage, newId: () => 'x' });
    store.add({ label: 'tea', durationSeconds: 240 });
    write.mockClear();
    events.emit('chronograph.presets', backend.data.get('chronograph.presets') ?? null);
    expect(names(other.getSnapshot().items).at(-1)).toBe('tea|240');
    expect(write).not.toHaveBeenCalled();
  });

  it('adopts a key removed in another tab as the built-ins', () => {
    const { store, events } = setup();
    store.add({ label: 'tea', durationSeconds: 240 });
    events.emit('chronograph.presets', null);
    expect(store.getSnapshot().isDefault).toBe(true);
  });
});
