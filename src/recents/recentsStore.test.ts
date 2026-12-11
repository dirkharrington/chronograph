import { describe, expect, it, vi } from 'vitest';
import { createAppStorage } from '../storage/appStorage';
import { recentsKey } from '../storage/keys';
import { FakeClock } from '../test/fakes/fakeClock';
import { createFakeIds } from '../test/fakes/fakeIds';
import { FakeBackend, FakeStorageEvents } from '../test/fakes/fakeStorage';
import { createRecentsStore } from './recentsStore';

const ID = '6f1c2d4e-8a9b-4c3d-9e2f-1a2b3c4d5e6f';

function setup(initial?: string) {
  const backend = new FakeBackend();
  if (initial !== undefined) backend.data.set('chronograph.recents', initial);
  const events = new FakeStorageEvents();
  const storage = createAppStorage({ getBackend: () => backend, events });
  const clock = new FakeClock(1000);
  const store = createRecentsStore({ storage, clock, newId: createFakeIds() });
  return { backend, events, storage, clock, store };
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
      { id: 'id-1', label: 'tea', durationSeconds: 240, lastUsedAtMs: 1000 },
    ]);
    expect(JSON.parse(backend.data.get('chronograph.recents') ?? '')).toEqual({
      version: 1,
      items: store.getSnapshot(),
    });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('merges a repeat start and moves it to the front', () => {
    const { clock, store } = setup();
    store.add({ label: 'tea', durationSeconds: 240 });
    store.add({ label: 'eggs', durationSeconds: 90 });
    clock.advance(500);
    store.add({ label: 'Tea', durationSeconds: 240 });
    expect(store.getSnapshot().map((i) => [i.id, i.label, i.lastUsedAtMs])).toEqual([
      ['id-1', 'Tea', 1500],
      ['id-2', 'eggs', 1000],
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
      { id: ID, label: 'tea', durationSeconds: 240, lastUsedAtMs: 5 },
    ]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(backend.data.has('chronograph.recents')).toBe(false);
    events.emit('chronograph.recents', null);
    expect(store.getSnapshot()).toBe(recentsKey.fallback);
  });

  it('keeps working when storage is unavailable', () => {
    const storage = createAppStorage({ getBackend: () => null, events: new FakeStorageEvents() });
    const store = createRecentsStore({ storage, clock: new FakeClock(1), newId: createFakeIds() });
    store.add({ label: 'tea', durationSeconds: 240 });
    expect(store.getSnapshot()).toHaveLength(1);
  });
});
