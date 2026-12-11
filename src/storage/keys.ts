import { manifest } from '../assets/assets';
import { MAX_LABEL_LENGTH, normaliseLabel } from '../domain/duration';
import type { TimerSpec, TimerState } from '../domain/timerMachine';
import type { PersistedKey } from './appStorage';

/**
 * Persisted keys (contracts/storage.schema.json). Every `decode` is an allow-list guard: it reads own properties only,
 * rejects unknown properties (so `__proto__` and `constructor` payloads fail) and returns a NEW object.
 */

/** Structurally identical copies of the owners' types (contracts/modules.md): `Settings` in settingsStore.ts (F5). */
export type ThemeSetting = 'light' | 'dark' | 'system';
export interface Settings {
  readonly soundId: string;
  readonly volume: number;
  readonly backgroundId: string;
  readonly theme: ThemeSetting;
  readonly notificationsEnabled: boolean;
}
/** Copy of `RecentTimer` in src/domain/recents.ts (F4). */
export interface RecentTimer {
  readonly id: string;
  readonly label: string | null;
  readonly durationSeconds: number;
  readonly lastUsedAtMs: number;
}

const MAX_EPOCH_MS = 8_640_000_000_000_000;
const MAX_SEGMENT_MS = 86_400_000;
const MAX_RECENTS = 10;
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
const SETTINGS_FALLBACK: Settings = {
  soundId: manifest.defaults.soundId,
  volume: 70,
  backgroundId: manifest.defaults.backgroundId,
  theme: 'system',
  notificationsEnabled: false,
};

function decodeSettings(value: unknown): Settings | null {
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

export const settingsKey: PersistedKey<Settings> = {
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
// recents
// ---------------------------------------------------------------------------
/** Merge key, as in `recentKey` (src/domain/recents.ts, F4). */
function mergeKey(item: RecentTimer): string {
  return `${item.label?.toLocaleLowerCase('und') ?? ''}|${item.durationSeconds}`;
}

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
    const key = mergeKey(item);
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

/** 'idle' has no persisted form (the key is removed), so encoding it throws and `AppStorage.write` drops the call. */
function encodeActive(state: TimerState): unknown {
  if (state.status === 'idle') throw new Error('idle is persisted by removing the key');
  const timer = { label: state.timer.label, durationSeconds: state.timer.durationSeconds };
  switch (state.status) {
    case 'running':
      return {
        version: 1,
        timer,
        state: { status: 'running', endsAtMs: state.endsAtMs, segmentMs: state.segmentMs },
      };
    case 'paused':
      return {
        version: 1,
        timer,
        state: { status: 'paused', remainingMs: state.remainingMs, segmentMs: state.segmentMs },
      };
    case 'ringing':
      return { version: 1, timer, state: { status: 'ringing', endedAtMs: state.endedAtMs } };
  }
}

export const activeKey: PersistedKey<TimerState> = {
  key: 'chronograph.active',
  currentVersion: 1,
  migrations: {},
  decode: decodeActive,
  encode: encodeActive,
  fallback: { status: 'idle' },
};
