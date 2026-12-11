import { describe, expect, it, vi } from 'vitest';
import type { AssetManifest } from '../assets/assets';
import { manifest as realManifest } from '../assets/assets';
import { createAppStorage } from '../storage/appStorage';
import { FakeBackend, FakeStorageEvents } from '../test/fakes/fakeStorage';
import { DEFAULT_SETTINGS, createSettingsStore, type Settings } from './settingsStore';

const manifest: AssetManifest = {
  defaults: { soundId: 'chime', backgroundId: 'plain' },
  sounds: [
    { id: 'chime', title: 'Chime', loopGapMs: 800, source: { kind: 'synth', recipe: 'chime' } },
    { id: 'beeper', title: 'Beeper', loopGapMs: 500, source: { kind: 'synth', recipe: 'beeper' } },
  ],
  backgrounds: [
    {
      id: 'forest',
      title: 'Forest',
      url: '/forest.webp',
      thumbUrl: '/forest-t.webp',
      tone: 'dark',
      objectPosition: 'center',
    },
  ],
  credits: [],
};

const KEY = 'chronograph.settings';
const stored = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    version: 1,
    soundId: 'beeper',
    volume: 40,
    backgroundId: 'forest',
    theme: 'dark',
    notificationsEnabled: true,
    ...over,
  });

function setup(initial?: string) {
  const backend = new FakeBackend();
  if (initial !== undefined) backend.data.set(KEY, initial);
  const events = new FakeStorageEvents();
  const storage = createAppStorage({ getBackend: () => backend, events });
  const store = createSettingsStore({ storage, manifest });
  return { backend, events, store };
}

describe('DEFAULT_SETTINGS', () => {
  it('uses the bundled manifest defaults', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      soundId: realManifest.defaults.soundId,
      volume: 70,
      backgroundId: realManifest.defaults.backgroundId,
      theme: 'system',
      notificationsEnabled: false,
    });
  });
});

describe('createSettingsStore', () => {
  it('starts from the manifest defaults when nothing is stored', () => {
    const { store } = setup();
    expect(store.getSnapshot()).toEqual({
      soundId: 'chime',
      volume: 70,
      backgroundId: 'plain',
      theme: 'system',
      notificationsEnabled: false,
    });
  });

  it('reads stored settings', () => {
    const { store } = setup(stored());
    expect(store.getSnapshot()).toEqual({
      soundId: 'beeper',
      volume: 40,
      backgroundId: 'forest',
      theme: 'dark',
      notificationsEnabled: true,
    });
  });

  it('repairs unknown ids on read and keeps plain', () => {
    const { store } = setup(stored({ soundId: 'gone', backgroundId: 'removed' }));
    expect(store.getSnapshot().soundId).toBe('chime');
    expect(store.getSnapshot().backgroundId).toBe('plain');
    expect(setup(stored({ backgroundId: 'plain' })).store.getSnapshot().backgroundId).toBe(
      'plain',
    );
  });

  it('falls back to defaults for an invalid stored payload', () => {
    expect(setup('{"version":1,"volume":999}').store.getSnapshot().volume).toBe(70);
  });

  it('returns a stable snapshot until something changes', () => {
    const { store } = setup();
    expect(store.getSnapshot()).toBe(store.getSnapshot());
  });

  it('updates, persists and notifies', () => {
    const { store, backend } = setup();
    const listener = vi.fn();
    const off = store.subscribe(listener);
    store.update({
      theme: 'light',
      notificationsEnabled: true,
      soundId: 'beeper',
      backgroundId: 'forest',
    });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot()).toEqual({
      soundId: 'beeper',
      volume: 70,
      backgroundId: 'forest',
      theme: 'light',
      notificationsEnabled: true,
    });
    expect(JSON.parse(backend.data.get(KEY) as string)).toEqual({
      version: 1,
      ...store.getSnapshot(),
    });
    off();
    store.update({ volume: 10 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().volume).toBe(10);
  });

  it('clamps and rounds volume', () => {
    const { store } = setup();
    store.update({ volume: 150 });
    expect(store.getSnapshot().volume).toBe(100);
    store.update({ volume: -5 });
    expect(store.getSnapshot().volume).toBe(0);
    store.update({ volume: 33.6 });
    expect(store.getSnapshot().volume).toBe(34);
    store.update({ volume: Number.NaN });
    expect(store.getSnapshot().volume).toBe(34);
    store.update({ volume: Number.POSITIVE_INFINITY });
    expect(store.getSnapshot().volume).toBe(34);
  });

  it('replaces unknown ids in a patch with the defaults', () => {
    const { store } = setup(stored());
    store.update({ soundId: 'nope', backgroundId: 'nope' });
    expect(store.getSnapshot().soundId).toBe('chime');
    expect(store.getSnapshot().backgroundId).toBe('plain');
  });

  it('ignores invalid or absent patch fields', () => {
    const { store } = setup(stored());
    const before = store.getSnapshot();
    const bad = {
      soundId: 5,
      volume: '3',
      backgroundId: null,
      theme: 'neon',
      notificationsEnabled: 'yes',
    } as unknown as Partial<Settings>;
    store.update(bad);
    expect(store.getSnapshot()).toBe(before);
    store.update({});
    expect(store.getSnapshot()).toBe(before);
  });

  it('keeps the snapshot and does not notify when nothing changed', () => {
    const { store } = setup();
    const listener = vi.fn();
    store.subscribe(listener);
    const before = store.getSnapshot();
    store.update({ theme: 'system' });
    expect(store.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it('adopts a change from another tab, repaired, without writing it back', () => {
    const { store, events, backend } = setup();
    const listener = vi.fn();
    store.subscribe(listener);
    const setItem = vi.spyOn(backend, 'setItem');
    const payload = stored({ soundId: 'gone', theme: 'light' });
    events.emit(KEY, payload);
    expect(store.getSnapshot().theme).toBe('light');
    expect(store.getSnapshot().soundId).toBe('chime');
    expect(listener).toHaveBeenCalledTimes(1);
    events.emit(KEY, payload);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(setItem).not.toHaveBeenCalled();
  });
});
