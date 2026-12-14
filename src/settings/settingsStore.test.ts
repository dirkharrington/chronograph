import { describe, expect, it, vi } from 'vitest';
import type { AssetManifest } from '../assets/assets';
import { manifest as realManifest } from '../assets/assets';
import { createAppStorage } from '../storage/appStorage';
import { FakeBackend, FakeStorageEvents } from '../test/fakes/fakeStorage';
import {
  DEFAULT_SETTINGS,
  createSettingsStore,
  type BackgroundRotation,
  type Settings,
} from './settingsStore';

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
const DKEY = 'chronograph.display';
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

function setup(initial?: string, display?: string, m: AssetManifest = manifest) {
  const backend = new FakeBackend();
  if (initial !== undefined) backend.data.set(KEY, initial);
  if (display !== undefined) backend.data.set(DKEY, display);
  const events = new FakeStorageEvents();
  const storage = createAppStorage({ getBackend: () => backend, events });
  const store = createSettingsStore({ storage, manifest: m });
  return { backend, events, store, storage };
}

const ROT: BackgroundRotation = {
  intervalMinutes: 15,
  anchorAtMs: 5000,
  startBackgroundId: 'forest',
};
const display = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ version: 1, progressDirection: 'fill', rotation: null, ...over });
const noPhotos: AssetManifest = { ...manifest, backgrounds: [] };

describe('DEFAULT_SETTINGS', () => {
  it('uses the bundled manifest defaults', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      soundId: realManifest.defaults.soundId,
      volume: 70,
      backgroundId: realManifest.defaults.backgroundId,
      theme: 'system',
      notificationsEnabled: false,
      progressDirection: 'fill',
      rotation: null,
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
      progressDirection: 'fill',
      rotation: null,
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
      progressDirection: 'fill',
      rotation: null,
    });
  });

  it('repairs unknown ids on read and keeps plain', () => {
    const { store } = setup(stored({ soundId: 'gone', backgroundId: 'removed' }));
    expect(store.getSnapshot().soundId).toBe('chime');
    expect(store.getSnapshot().backgroundId).toBe('plain');
    expect(setup(stored({ backgroundId: 'plain' })).store.getSnapshot().backgroundId).toBe('plain');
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
      progressDirection: 'fill',
      rotation: null,
    });
    expect(JSON.parse(backend.data.get(KEY) as string)).toEqual({
      version: 1,
      soundId: 'beeper',
      volume: 70,
      backgroundId: 'forest',
      theme: 'light',
      notificationsEnabled: true,
    });
    expect(backend.data.has(DKEY)).toBe(false);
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

describe('display preferences (chronograph.display, ADR 0007)', () => {
  it('(3) an existing user with only chronograph.settings gets fill and no rotation', () => {
    const { store, backend } = setup(stored());
    expect(store.getSnapshot()).toEqual({
      soundId: 'beeper',
      volume: 40,
      backgroundId: 'forest',
      theme: 'dark',
      notificationsEnabled: true,
      progressDirection: 'fill',
      rotation: null,
    });
    expect(backend.data.has(DKEY)).toBe(false);
  });

  it('reads stored display preferences', () => {
    const { store } = setup(undefined, display({ progressDirection: 'drain', rotation: ROT }));
    expect(store.getSnapshot().progressDirection).toBe('drain');
    expect(store.getSnapshot().rotation).toEqual(ROT);
  });

  it('(4) a direction update writes display once and leaves the settings string alone', () => {
    const { store, backend } = setup(stored());
    const before = backend.data.get(KEY);
    const setItem = vi.spyOn(backend, 'setItem');
    store.update({ progressDirection: 'drain' });
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(setItem).toHaveBeenCalledWith(DKEY, expect.any(String));
    expect(JSON.parse(backend.data.get(DKEY) as string)).toEqual({
      version: 1,
      progressDirection: 'drain',
      rotation: null,
    });
    expect(backend.data.get(KEY)).toBe(before);
    expect(store.getSnapshot().progressDirection).toBe('drain');
    // positive control: a settings field does change the settings string
    store.update({ volume: 50 });
    expect(backend.data.get(KEY)).not.toBe(before);
  });

  it('(5) a photo pick that stops rotation writes settings then display and notifies once', () => {
    const { store, backend } = setup(stored(), display({ rotation: ROT }));
    const setItem = vi.spyOn(backend, 'setItem');
    const listener = vi.fn();
    store.subscribe(listener);
    store.update({ backgroundId: 'plain', rotation: null });
    expect(setItem.mock.calls.map((c) => c[0])).toEqual([KEY, DKEY]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().rotation).toBeNull();
    expect(store.getSnapshot().backgroundId).toBe('plain');
  });

  it('(6) ignores invalid direction and rotation patches without writing', () => {
    const { store, backend } = setup(stored());
    const before = store.getSnapshot();
    const setItem = vi.spyOn(backend, 'setItem');
    const bad: unknown[] = [
      { progressDirection: 'up' },
      { rotation: { ...ROT, intervalMinutes: 10 } },
      { rotation: { ...ROT, anchorAtMs: 1.5 } },
      { rotation: { ...ROT, anchorAtMs: -1 } },
      { rotation: { ...ROT, anchorAtMs: 2 ** 53 } },
      { rotation: 'on' },
    ];
    for (const patch of bad) {
      store.update(patch as Partial<Settings>);
      expect(store.getSnapshot()).toBe(before);
    }
    expect(setItem).not.toHaveBeenCalled();
    // positive control: a valid rotation in the same harness writes once
    store.update({ rotation: ROT });
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().rotation).toEqual(ROT);
  });

  it('publishes a new rotation object, not the patch', () => {
    const { store } = setup(stored());
    store.update({ rotation: ROT });
    expect(store.getSnapshot().rotation).not.toBe(ROT);
  });

  it('(7) repairs an unknown start id to the first photo, at boot, on update and on events', () => {
    const gone = { ...ROT, startBackgroundId: 'gone' };
    expect(setup(undefined, display({ rotation: gone })).store.getSnapshot().rotation).toEqual(ROT);
    const { store, events, backend } = setup(stored());
    store.update({ rotation: gone });
    expect(store.getSnapshot().rotation).toEqual(ROT);
    expect(
      (JSON.parse(backend.data.get(DKEY) as string) as { rotation: unknown }).rotation,
    ).toEqual(ROT);
    store.update({ rotation: null });
    events.emit(DKEY, display({ rotation: gone }));
    expect(store.getSnapshot().rotation).toEqual(ROT);
  });

  it('(7) with no photos, rotation becomes null', () => {
    const { store, events } = setup(undefined, display({ rotation: ROT }), noPhotos);
    expect(store.getSnapshot().rotation).toBeNull();
    store.update({ rotation: ROT });
    expect(store.getSnapshot().rotation).toBeNull();
    events.emit(DKEY, display({ rotation: ROT }));
    expect(store.getSnapshot().rotation).toBeNull();
  });

  it('(8) each key event changes only its own fields', () => {
    const { store, events } = setup(
      stored(),
      display({ progressDirection: 'drain', rotation: ROT }),
    );
    const listener = vi.fn();
    store.subscribe(listener);
    events.emit(KEY, stored({ theme: 'light' }));
    expect(store.getSnapshot()).toMatchObject({
      theme: 'light',
      progressDirection: 'drain',
      rotation: ROT,
    });
    events.emit(DKEY, display({ progressDirection: 'fill' }));
    expect(store.getSnapshot()).toMatchObject({
      theme: 'light',
      progressDirection: 'fill',
      rotation: null,
    });
    expect(listener).toHaveBeenCalledTimes(2);
    const same = store.getSnapshot();
    events.emit(DKEY, display({ progressDirection: 'fill' }));
    events.emit(KEY, stored({ theme: 'light' }));
    expect(store.getSnapshot()).toBe(same);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('treats an identical rotation from an event as no change', () => {
    const { store, events } = setup(stored(), display({ rotation: ROT }));
    const before = store.getSnapshot();
    events.emit(DKEY, display({ rotation: { ...ROT } }));
    expect(store.getSnapshot()).toBe(before);
    events.emit(DKEY, display({ rotation: { ...ROT, anchorAtMs: 6000 } }));
    expect(store.getSnapshot()).not.toBe(before);
    events.emit(DKEY, display({ rotation: { ...ROT, intervalMinutes: 5, anchorAtMs: 6000 } }));
    expect(store.getSnapshot().rotation?.intervalMinutes).toBe(5);
    events.emit(DKEY, display({ rotation: { ...ROT, intervalMinutes: 5 } }));
    expect(store.getSnapshot().rotation?.anchorAtMs).toBe(5000);
    events.emit(DKEY, display());
    expect(store.getSnapshot().rotation).toBeNull();
  });

  it('(9) nothing display-related reaches chronograph.settings', () => {
    const { store, backend } = setup(stored());
    store.update({ progressDirection: 'drain' });
    store.update({ rotation: ROT });
    store.update({ theme: 'light' });
    const raw = JSON.parse(backend.data.get(KEY) as string) as Record<string, unknown>;
    expect(Object.keys(raw).sort()).toEqual([
      'backgroundId',
      'notificationsEnabled',
      'soundId',
      'theme',
      'version',
      'volume',
    ]);
  });
});
