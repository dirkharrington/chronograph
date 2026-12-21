import { manifest } from '../assets/assets';
import { MAX_LABEL_LENGTH, normaliseLabel } from '../domain/duration';
import { DEFAULT_PRESETS, MAX_PRESETS } from '../domain/presets';
import {
  MAX_PINNED,
  MAX_RECENTS,
  recentKey,
  type RecentTimer,
  type SavedTimer,
} from '../domain/recents';
import type { ActiveTimerState, TimerSpec, TimerState } from '../domain/timerMachine';
import { MAX_TIMERS, type ActiveTimer, type TimerSet } from '../domain/timerSet';
import type {
  BackgroundRotation,
  DisplayPrefs,
  StoredSettings,
  ThemeSetting,
} from '../settings/settingsStore';
import type { PersistedKey } from './appStorage';

/**
 * Persisted keys (contracts/storage.schema.json). Every `decode` is an allow-list guard: it reads own properties only,
 * rejects unknown properties (so `__proto__` and `constructor` payloads fail) and returns a NEW object.
 */

// The largest time a JavaScript Date can hold, so every stored timestamp can still be turned into a Date.
const MAX_EPOCH_MS = 8_640_000_000_000_000;
// 24 hours, the same ceiling as the longest timer (MAX_SECONDS in domain/duration) expressed in milliseconds.
const MAX_SEGMENT_MS = 86_400_000;
const ASSET_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const THEMES: readonly string[] = ['light', 'dark', 'system'];

type Obj = Record<string, unknown>;

/** The object if it is a plain record whose own keys are exactly `keys` (all required, none extra). */
function exactRecord(value: unknown, keys: readonly string[]): Obj | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const own = Object.keys(value);
  if (own.length !== keys.length) return null;
  return keys.every((k) => Object.hasOwn(value, k)) ? (value as Obj) : null;
}

function intIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isAssetId(value: unknown): value is string {
  return (
    typeof value === 'string' && value.length >= 1 && value.length <= 40 && ASSET_ID.test(value)
  );
}

/** A stored label must already be normalised: normaliseLabel(label) === label, 1..MAX_LABEL_LENGTH code points. */
function isLabel(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    // A code point takes at most two UTF-16 units, so this rejects oversize text before Array.from copies it.
    value.length <= MAX_LABEL_LENGTH * 2 &&
    Array.from(value).length <= MAX_LABEL_LENGTH &&
    normaliseLabel(value) === value
  );
}

function isNullableLabel(value: unknown): value is string | null {
  return value === null || isLabel(value);
}

// ---------------------------------------------------------------------------
// settings
// ---------------------------------------------------------------------------
const SETTINGS_FALLBACK: StoredSettings = {
  soundId: manifest.defaults.soundId,
  volume: 70,
  backgroundId: manifest.defaults.backgroundId,
  theme: 'system',
  notificationsEnabled: false,
};

function decodeSettings(value: unknown): StoredSettings | null {
  const r = exactRecord(value, [
    'version',
    'soundId',
    'volume',
    'backgroundId',
    'theme',
    'notificationsEnabled',
  ]);
  if (r === null) return null;
  const { version, soundId, volume, backgroundId, theme, notificationsEnabled } = r;
  if (
    version !== 1 ||
    !isAssetId(soundId) ||
    !intIn(volume, 0, 100) ||
    !isAssetId(backgroundId) ||
    typeof theme !== 'string' ||
    !THEMES.includes(theme) ||
    typeof notificationsEnabled !== 'boolean'
  ) {
    return null;
  }
  return { soundId, volume, backgroundId, theme: theme as ThemeSetting, notificationsEnabled };
}

export const settingsKey: PersistedKey<StoredSettings> = {
  key: 'chronograph.settings',
  currentVersion: 1,
  migrations: {},
  decode: decodeSettings,
  encode: (s) => ({
    version: 1,
    soundId: s.soundId,
    volume: s.volume,
    backgroundId: s.backgroundId,
    theme: s.theme,
    notificationsEnabled: s.notificationsEnabled,
  }),
  fallback: SETTINGS_FALLBACK,
};

// ---------------------------------------------------------------------------
// display (1.12.0, ADR 0007)
// ---------------------------------------------------------------------------
const DISPLAY_FALLBACK: DisplayPrefs = { progressDirection: 'fill', rotation: null };

function decodeRotation(value: unknown): BackgroundRotation | null {
  const r = exactRecord(value, ['intervalMinutes', 'anchorAtMs', 'startBackgroundId']);
  if (r === null) return null;
  const { intervalMinutes, anchorAtMs, startBackgroundId } = r;
  if (
    (intervalMinutes !== 5 && intervalMinutes !== 15 && intervalMinutes !== 60) ||
    !intIn(anchorAtMs, 0, MAX_EPOCH_MS) ||
    !isAssetId(startBackgroundId)
  ) {
    return null;
  }
  return {
    intervalMinutes: intervalMinutes,
    anchorAtMs,
    startBackgroundId,
  };
}

function decodeDisplay(value: unknown): DisplayPrefs | null {
  const r = exactRecord(value, ['version', 'progressDirection', 'rotation']);
  if (r === null) return null;
  const { version, progressDirection, rotation } = r;
  if (version !== 1 || (progressDirection !== 'fill' && progressDirection !== 'drain')) {
    return null;
  }
  if (rotation === null) return { progressDirection, rotation: null };
  const decoded = decodeRotation(rotation);
  return decoded === null ? null : { progressDirection, rotation: decoded };
}

export const displayKey: PersistedKey<DisplayPrefs> = {
  key: 'chronograph.display',
  currentVersion: 1,
  migrations: {},
  decode: decodeDisplay,
  encode: (d) => ({
    version: 1,
    progressDirection: d.progressDirection,
    rotation:
      d.rotation === null
        ? null
        : {
            intervalMinutes: d.rotation.intervalMinutes,
            anchorAtMs: d.rotation.anchorAtMs,
            startBackgroundId: d.rotation.startBackgroundId,
          },
  }),
  fallback: DISPLAY_FALLBACK,
};

// ---------------------------------------------------------------------------
// recents
// ---------------------------------------------------------------------------
function decodeRecentItem(value: unknown): RecentTimer | null {
  const r = exactRecord(value, ['id', 'label', 'durationSeconds', 'lastUsedAtMs']);
  if (r === null) return null;
  const { id, label, durationSeconds, lastUsedAtMs } = r;
  if (
    typeof id !== 'string' ||
    !UUID.test(id) ||
    !isNullableLabel(label) ||
    !intIn(durationSeconds, 1, 86_400) ||
    !intIn(lastUsedAtMs, 0, MAX_EPOCH_MS)
  ) {
    return null;
  }
  return { id, label, durationSeconds, lastUsedAtMs };
}

/**
 * Beyond the schema: the list must be sorted by lastUsedAtMs descending (otherwise the whole key is invalid); an entry
 * whose id or merge key was already seen (an older duplicate) is dropped, keeping the newest.
 */
function decodeRecents(value: unknown): readonly RecentTimer[] | null {
  const r = exactRecord(value, ['version', 'items']);
  if (r === null || r['version'] !== 1) return null;
  const raw = r['items'];
  if (!Array.isArray(raw) || raw.length > MAX_RECENTS) return null;
  const items: RecentTimer[] = [];
  const ids = new Set<string>();
  const merged = new Set<string>();
  let previous = Number.POSITIVE_INFINITY;
  for (const entry of raw as unknown[]) {
    const item = decodeRecentItem(entry);
    if (item === null || item.lastUsedAtMs > previous) return null;
    previous = item.lastUsedAtMs;
    const key = recentKey(item);
    if (ids.has(item.id) || merged.has(key)) continue;
    ids.add(item.id);
    merged.add(key);
    items.push(item);
  }
  return items;
}

export const recentsKey: PersistedKey<readonly RecentTimer[]> = {
  key: 'chronograph.recents',
  currentVersion: 1,
  migrations: {},
  decode: decodeRecents,
  encode: (items) => ({
    version: 1,
    items: items.map((i) => ({
      id: i.id,
      label: i.label,
      durationSeconds: i.durationSeconds,
      lastUsedAtMs: i.lastUsedAtMs,
    })),
  }),
  fallback: Object.freeze([]),
};

// ---------------------------------------------------------------------------
// pins (1.13.0, B4, ADR 0009)
// ---------------------------------------------------------------------------
function decodeSavedItem(value: unknown): SavedTimer | null {
  const r = exactRecord(value, ['id', 'label', 'durationSeconds']);
  if (r === null) return null;
  const { id, label, durationSeconds } = r;
  if (
    typeof id !== 'string' ||
    !UUID.test(id) ||
    !isNullableLabel(label) ||
    !intIn(durationSeconds, 1, 86_400)
  ) {
    return null;
  }
  return { id, label, durationSeconds };
}

/** Schema-level checks, then drop any item whose id or merge key was seen earlier (the first survives). No order rule. */
function decodeSavedList(value: unknown, max: number): readonly SavedTimer[] | null {
  const r = exactRecord(value, ['version', 'items']);
  if (r === null || r['version'] !== 1) return null;
  const raw = r['items'];
  if (!Array.isArray(raw) || raw.length > max) return null;
  const items: SavedTimer[] = [];
  const ids = new Set<string>();
  const merged = new Set<string>();
  for (const entry of raw as unknown[]) {
    const item = decodeSavedItem(entry);
    if (item === null) return null;
    const key = recentKey(item);
    if (ids.has(item.id) || merged.has(key)) continue;
    ids.add(item.id);
    merged.add(key);
    items.push(item);
  }
  return items;
}

const decodePins = (value: unknown): readonly SavedTimer[] | null =>
  decodeSavedList(value, MAX_PINNED);

function encodeSaved(items: readonly SavedTimer[]): unknown {
  return {
    version: 1,
    items: items.map((i) => ({
      id: i.id,
      label: i.label,
      durationSeconds: i.durationSeconds,
    })),
  };
}

export const pinsKey: PersistedKey<readonly SavedTimer[]> = {
  key: 'chronograph.pins',
  currentVersion: 1,
  migrations: {},
  decode: decodePins,
  encode: encodeSaved,
  fallback: Object.freeze([]),
};

// presets (1.13.0, B7, ADR 0009): as pins, at most MAX_PRESETS, may be empty; absent or invalid = built-ins
export const presetsKey: PersistedKey<readonly SavedTimer[]> = {
  key: 'chronograph.presets',
  currentVersion: 1,
  migrations: {},
  decode: (value) => decodeSavedList(value, MAX_PRESETS),
  encode: encodeSaved,
  fallback: DEFAULT_PRESETS,
};

// ---------------------------------------------------------------------------
// active timer
// ---------------------------------------------------------------------------
function decodeTimerSpec(value: unknown): TimerSpec | null {
  const r = exactRecord(value, ['label', 'durationSeconds']);
  if (r === null) return null;
  const { label, durationSeconds } = r;
  return isNullableLabel(label) && intIn(durationSeconds, 1, 86_400)
    ? { label, durationSeconds }
    : null;
}

function decodeState(timer: TimerSpec, value: unknown): TimerState | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const status = (value as Obj)['status'];
  if (status === 'running') {
    const r = exactRecord(value, ['status', 'endsAtMs', 'segmentMs']);
    if (r === null) return null;
    const { endsAtMs, segmentMs } = r;
    return intIn(endsAtMs, 0, MAX_EPOCH_MS) && intIn(segmentMs, 1000, MAX_SEGMENT_MS)
      ? { status, timer, endsAtMs, segmentMs }
      : null;
  }
  if (status === 'paused') {
    const r = exactRecord(value, ['status', 'remainingMs', 'segmentMs']);
    if (r === null) return null;
    const { remainingMs, segmentMs } = r;
    return intIn(remainingMs, 0, MAX_SEGMENT_MS) &&
      intIn(segmentMs, 1000, MAX_SEGMENT_MS) &&
      remainingMs <= segmentMs
      ? { status, timer, remainingMs, segmentMs }
      : null;
  }
  if (status === 'ringing') {
    const r = exactRecord(value, ['status', 'endedAtMs']);
    if (r === null) return null;
    const { endedAtMs } = r;
    return intIn(endedAtMs, 0, MAX_EPOCH_MS) ? { status, timer, endedAtMs } : null;
  }
  return null;
}

function decodeActive(value: unknown): TimerState | null {
  const r = exactRecord(value, ['version', 'timer', 'state']);
  if (r === null || r['version'] !== 1) return null;
  const timer = decodeTimerSpec(r['timer']);
  return timer === null ? null : decodeState(timer, r['state']);
}

/** The `timer` and `state` payload of a timer that exists; field by field, so nothing else can leak into storage. */
function encodeTimerState(state: ActiveTimerState): { timer: unknown; state: unknown } {
  const timer = { label: state.timer.label, durationSeconds: state.timer.durationSeconds };
  switch (state.status) {
    case 'running':
      return {
        timer,
        state: { status: 'running', endsAtMs: state.endsAtMs, segmentMs: state.segmentMs },
      };
    case 'paused':
      return {
        timer,
        state: { status: 'paused', remainingMs: state.remainingMs, segmentMs: state.segmentMs },
      };
    case 'ringing':
      return { timer, state: { status: 'ringing', endedAtMs: state.endedAtMs } };
  }
}

/** 'idle' has no persisted form (the key is removed), so encoding it throws and `AppStorage.write` drops the call. */
function encodeActive(state: TimerState): unknown {
  if (state.status === 'idle') throw new Error('idle is persisted by removing the key');
  return { version: 1, ...encodeTimerState(state) };
}

export const activeKey: PersistedKey<TimerState> = {
  key: 'chronograph.active',
  currentVersion: 1,
  migrations: {},
  decode: decodeActive,
  encode: encodeActive,
  fallback: { status: 'idle' },
};

// ---------------------------------------------------------------------------
// timers (2.0.0, B16, ADR 0012)
// ---------------------------------------------------------------------------
function decodeTimerItem(value: unknown): ActiveTimer | null {
  const r = exactRecord(value, ['id', 'timer', 'state']);
  if (r === null) return null;
  const { id } = r;
  if (typeof id !== 'string' || !UUID.test(id)) return null;
  const timer = decodeTimerSpec(r['timer']);
  const state = timer === null ? null : decodeState(timer, r['state']);
  return state === null ? null : { id: id.toLowerCase(), state: state as ActiveTimerState };
}

/** 1..MAX_TIMERS items, any invalid item rejects the key; ids are lower-cased and a repeated id keeps the first item. */
function decodeTimers(value: unknown): TimerSet | null {
  const r = exactRecord(value, ['version', 'items']);
  if (r === null || r['version'] !== 1) return null;
  const raw = r['items'];
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_TIMERS) return null;
  const items: ActiveTimer[] = [];
  const ids = new Set<string>();
  for (const entry of raw as unknown[]) {
    const item = decodeTimerItem(entry);
    if (item === null) return null;
    if (ids.has(item.id)) continue;
    ids.add(item.id);
    items.push(item);
  }
  return items;
}

/** An empty set has no persisted form (the key is removed), so encoding it throws and `AppStorage.write` drops the call. */
function encodeTimers(set: TimerSet): unknown {
  if (set.length === 0) throw new Error('no timers is persisted by removing the key');
  return {
    version: 1,
    items: set.map((item) => ({ id: item.id, ...encodeTimerState(item.state) })),
  };
}

export const timersKey: PersistedKey<TimerSet> = {
  key: 'chronograph.timers',
  currentVersion: 1,
  migrations: {},
  decode: decodeTimers,
  encode: encodeTimers,
  fallback: Object.freeze([]),
};
