import {
  findBackground,
  findSound,
  manifest as bundledManifest,
  type AssetManifest,
} from '../assets/assets';
import type { AppStorage } from '../storage/appStorage';
import { displayKey, settingsKey } from '../storage/keys';

export type ThemeSetting = 'light' | 'dark' | 'system';

/** The five fields stored in chronograph.settings v1. */
export interface StoredSettings {
  readonly soundId: string; // manifest sound id
  readonly volume: number; // 0..100
  readonly backgroundId: string; // manifest background id or 'plain'; while rotating: the last fixed choice
  readonly theme: ThemeSetting;
  readonly notificationsEnabled: boolean;
}

/** B20. 'fill': the bar shows elapsed time (default). 'drain': it shows remaining time. */
export type ProgressDirection = 'fill' | 'drain';
/** B18. Minutes each photo shows. */
export type RotationIntervalMinutes = 5 | 15 | 60;
/** B18, ADR 0008. Rotation is derived from these three values and the clock; nothing is stored as it runs. */
export interface BackgroundRotation {
  readonly intervalMinutes: RotationIntervalMinutes;
  readonly anchorAtMs: number; // integer epoch ms: when rotation was turned on or its interval last changed
  readonly startBackgroundId: string; // a manifest photo id (unknown ids are repaired to the first photo)
}
/** ADR 0007. The fields stored in chronograph.display v1. */
export interface DisplayPrefs {
  readonly progressDirection: ProgressDirection;
  readonly rotation: BackgroundRotation | null; // null: show backgroundId
}

/** StoredSettings plus DisplayPrefs: the one settings object the UI reads. */
export interface Settings extends StoredSettings, DisplayPrefs {}

/**
 * soundId/backgroundId from manifest.defaults, volume 70, theme 'system', notificationsEnabled false,
 * progressDirection 'fill', rotation null.
 */
export const DEFAULT_SETTINGS: Settings = {
  soundId: bundledManifest.defaults.soundId,
  volume: 70,
  backgroundId: bundledManifest.defaults.backgroundId,
  theme: 'system',
  notificationsEnabled: false,
  progressDirection: 'fill',
  rotation: null,
};

export interface SettingsStore {
  getSnapshot(): Settings;
  subscribe(listener: () => void): () => void;
  /**
   * Clamps volume, replaces unknown ids with defaults, repairs rotation, then persists: chronograph.settings first when
   * the patch names a StoredSettings field, then chronograph.display when it names a valid progressDirection or rotation.
   */
  update(patch: Partial<Settings>): void;
}

const MAX_EPOCH_MS = 8_640_000_000_000_000;
const THEMES: readonly string[] = ['light', 'dark', 'system'];

function clampVolume(volume: number, fallback: number): number {
  if (!Number.isFinite(volume)) return fallback;
  return Math.min(100, Math.max(0, Math.round(volume)));
}

function isRotationPatch(value: unknown): value is BackgroundRotation {
  if (typeof value !== 'object' || value === null) return false;
  const { intervalMinutes, anchorAtMs } = value as Record<string, unknown>;
  return (
    (intervalMinutes === 5 || intervalMinutes === 15 || intervalMinutes === 60) &&
    typeof anchorAtMs === 'number' &&
    Number.isInteger(anchorAtMs) &&
    anchorAtMs >= 0 &&
    anchorAtMs <= MAX_EPOCH_MS
  );
}

function pickStored(s: Settings): StoredSettings {
  return {
    soundId: s.soundId,
    volume: s.volume,
    backgroundId: s.backgroundId,
    theme: s.theme,
    notificationsEnabled: s.notificationsEnabled,
  };
}

function pickDisplay(s: Settings): DisplayPrefs {
  return { progressDirection: s.progressDirection, rotation: s.rotation };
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
  const firstPhotoId = manifest.backgrounds[0]?.id;

  /** The five stored fields with unknown ids replaced by the manifest defaults and the volume clamped. */
  const repairStored = (s: StoredSettings): StoredSettings => ({
    soundId: findSound(manifest, s.soundId) === undefined ? defaults.soundId : s.soundId,
    volume: clampVolume(s.volume, defaults.volume),
    backgroundId:
      s.backgroundId === 'plain' || findBackground(manifest, s.backgroundId) !== undefined
        ? s.backgroundId
        : defaults.backgroundId,
    theme: s.theme,
    notificationsEnabled: s.notificationsEnabled,
  });

  /** A start id that is not a manifest photo becomes the first photo; without photos rotation is off. */
  const repairRotation = (r: BackgroundRotation | null): BackgroundRotation | null => {
    if (r === null || firstPhotoId === undefined) return null;
    return {
      intervalMinutes: r.intervalMinutes,
      anchorAtMs: r.anchorAtMs,
      startBackgroundId:
        findBackground(manifest, r.startBackgroundId) === undefined
          ? firstPhotoId
          : r.startBackgroundId,
    };
  };

  const repairDisplay = (d: DisplayPrefs): DisplayPrefs => ({
    progressDirection: d.progressDirection,
    rotation: repairRotation(d.rotation),
  });

  const sameRotation = (a: BackgroundRotation | null, b: BackgroundRotation | null): boolean =>
    a === b ||
    (a !== null &&
      b !== null &&
      a.intervalMinutes === b.intervalMinutes &&
      a.anchorAtMs === b.anchorAtMs &&
      a.startBackgroundId === b.startBackgroundId);

  const same = (a: Settings, b: Settings): boolean =>
    a.soundId === b.soundId &&
    a.volume === b.volume &&
    a.backgroundId === b.backgroundId &&
    a.theme === b.theme &&
    a.notificationsEnabled === b.notificationsEnabled &&
    a.progressDirection === b.progressDirection &&
    sameRotation(a.rotation, b.rotation);

  let snapshot: Settings = {
    ...repairStored(storage.read(settingsKey)),
    ...repairDisplay(storage.read(displayKey)),
  };

  /** Keeps the snapshot reference when nothing changed. */
  const adopt = (next: Settings): void => {
    // useSyncExternalStore compares snapshots by identity, so an equal value must not become a new object.
    if (same(snapshot, next)) return;
    snapshot = next;
    for (const listener of [...listeners]) listener();
  };

  // Each key arrives as its own storage event and replaces only its half; the other half stays as it is now.
  storage.onExternalChange(settingsKey, (value) => {
    adopt({ ...repairStored(value), ...pickDisplay(snapshot) });
  });
  storage.onExternalChange(displayKey, (value) => {
    adopt({ ...pickStored(snapshot), ...repairDisplay(value) });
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
      const namesStored =
        patch.soundId !== undefined ||
        patch.volume !== undefined ||
        patch.backgroundId !== undefined ||
        patch.theme !== undefined ||
        patch.notificationsEnabled !== undefined;
      const stored = repairStored({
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
      const directionOk = patch.progressDirection === 'fill' || patch.progressDirection === 'drain';
      const rotationOk = patch.rotation === null || isRotationPatch(patch.rotation);
      const display = repairDisplay({
        progressDirection: directionOk ? patch.progressDirection : current.progressDirection,
        rotation: rotationOk ? patch.rotation : current.rotation,
      });
      if (namesStored) storage.write(settingsKey, stored);
      if (directionOk || rotationOk) storage.write(displayKey, display);
      adopt({ ...stored, ...display });
    },
  };
}
