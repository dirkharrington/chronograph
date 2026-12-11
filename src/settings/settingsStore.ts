import {
  findBackground,
  findSound,
  manifest as bundledManifest,
  type AssetManifest,
} from '../assets/assets';
import type { AppStorage } from '../storage/appStorage';
import { settingsKey } from '../storage/keys';

export type ThemeSetting = 'light' | 'dark' | 'system';

export interface Settings {
  readonly soundId: string; // manifest sound id
  readonly volume: number; // 0..100
  readonly backgroundId: string; // manifest background id or 'plain'
  readonly theme: ThemeSetting;
  readonly notificationsEnabled: boolean;
}

/** soundId/backgroundId from manifest.defaults, volume 70, theme 'system', notificationsEnabled false. */
export const DEFAULT_SETTINGS: Settings = {
  soundId: bundledManifest.defaults.soundId,
  volume: 70,
  backgroundId: bundledManifest.defaults.backgroundId,
  theme: 'system',
  notificationsEnabled: false,
};

export interface SettingsStore {
  getSnapshot(): Settings;
  subscribe(listener: () => void): () => void;
  /** Clamps volume, replaces unknown ids with defaults, then persists. */
  update(patch: Partial<Settings>): void;
}

const THEMES: readonly string[] = ['light', 'dark', 'system'];

function clampVolume(volume: number, fallback: number): number {
  if (!Number.isFinite(volume)) return fallback;
  return Math.min(100, Math.max(0, Math.round(volume)));
}

export function createSettingsStore(deps: {
  storage: AppStorage;
  manifest: AssetManifest;
}): SettingsStore {
  const { storage, manifest } = deps;
  const listeners = new Set<() => void>();
  const defaults: Settings = {
    ...DEFAULT_SETTINGS,
    soundId: manifest.defaults.soundId,
    backgroundId: manifest.defaults.backgroundId,
  };

  /** A complete Settings with unknown ids replaced by the manifest defaults and the volume clamped. */
  const repair = (s: Settings): Settings => ({
    soundId: findSound(manifest, s.soundId) === undefined ? defaults.soundId : s.soundId,
    volume: clampVolume(s.volume, defaults.volume),
    backgroundId:
      s.backgroundId === 'plain' || findBackground(manifest, s.backgroundId) !== undefined
        ? s.backgroundId
        : defaults.backgroundId,
    theme: s.theme,
    notificationsEnabled: s.notificationsEnabled,
  });

  const same = (a: Settings, b: Settings): boolean =>
    a.soundId === b.soundId &&
    a.volume === b.volume &&
    a.backgroundId === b.backgroundId &&
    a.theme === b.theme &&
    a.notificationsEnabled === b.notificationsEnabled;

  let snapshot: Settings = repair(storage.read(settingsKey));

  /** Keeps the snapshot reference when nothing changed. */
  const adopt = (next: Settings): void => {
    if (same(snapshot, next)) return;
    snapshot = next;
    for (const listener of [...listeners]) listener();
  };

  storage.onExternalChange(settingsKey, (value) => {
    adopt(repair(value));
  });

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    update(patch) {
      const current = snapshot;
      const next = repair({
        soundId: typeof patch.soundId === 'string' ? patch.soundId : current.soundId,
        volume:
          typeof patch.volume === 'number'
            ? clampVolume(patch.volume, current.volume)
            : current.volume,
        backgroundId:
          typeof patch.backgroundId === 'string' ? patch.backgroundId : current.backgroundId,
        theme:
          typeof patch.theme === 'string' && THEMES.includes(patch.theme)
            ? patch.theme
            : current.theme,
        notificationsEnabled:
          typeof patch.notificationsEnabled === 'boolean'
            ? patch.notificationsEnabled
            : current.notificationsEnabled,
      });
      storage.write(settingsKey, next);
      adopt(next);
    },
  };
}
