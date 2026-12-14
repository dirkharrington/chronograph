import type { IdFactory } from '../platform/types';
import { formatDuration, toDisplayLabel } from './duration';
import { recentKey, type SavedTimer } from './recents';
import type { TimerSpec } from './timerMachine';

/** At most this many preset chips (B7, contract 1.13.0, ADR 0009). */
export const MAX_PRESETS = 8;

/** The built-in chips, shown while chronograph.presets is absent or invalid. Fixed ids are valid UUIDs. */
export const DEFAULT_PRESETS: readonly SavedTimer[] = Object.freeze(
  [60, 180, 300, 600, 1500].map((durationSeconds, i) =>
    Object.freeze({
      id: `00000000-0000-4000-8000-00000000000${String(i + 1)}`,
      label: null,
      durationSeconds,
    }),
  ),
);

export type PresetError = 'full' | 'duplicate';

function isDuplicate(
  list: readonly SavedTimer[],
  spec: TimerSpec,
  exceptId: string | null,
): boolean {
  const key = recentKey(spec);
  return list.some((p) => p.id !== exceptId && recentKey(p) === key);
}

/** A new preset goes last with `newId()`. */
export function addPreset(
  list: readonly SavedTimer[],
  spec: TimerSpec,
  newId: IdFactory,
): readonly SavedTimer[] | PresetError {
  if (list.length >= MAX_PRESETS) return 'full';
  if (isDuplicate(list, spec, null)) return 'duplicate';
  return [...list, { id: newId(), label: spec.label, durationSeconds: spec.durationSeconds }];
}

/** An edit keeps the id and the position. */
export function editPreset(
  list: readonly SavedTimer[],
  id: string,
  spec: TimerSpec,
): readonly SavedTimer[] | PresetError {
  if (isDuplicate(list, spec, id)) return 'duplicate';
  return list.map((p) =>
    p.id === id ? { id, label: spec.label, durationSeconds: spec.durationSeconds } : p,
  );
}

/** Returns the same list (===) when the id is not present. */
export function removePreset(list: readonly SavedTimer[], id: string): readonly SavedTimer[] {
  return list.some((p) => p.id === id) ? list.filter((p) => p.id !== id) : list;
}

/** Visible text of a chip and the edit prefill: "tea 4 min" is `presetText`, "tea · 4 min" is the chip. */
export function presetText(spec: TimerSpec): string {
  const time = formatDuration(spec.durationSeconds);
  return spec.label === null ? time : `${spec.label} ${time}`;
}

/** "tea · 4 min" or "4 min": a chip's visible text, so it is also its accessible name. Display-safe. */
export function presetChipText(spec: TimerSpec): string {
  const shown = toDisplayLabel(spec.label);
  const time = formatDuration(spec.durationSeconds);
  return shown === null ? time : `${shown} \u00B7 ${time}`;
}

/** "tea, 4 min" or "4 min": for button names such as "Edit tea, 4 min". */
export function presetSpokenName(spec: TimerSpec): string {
  const shown = toDisplayLabel(spec.label);
  const time = formatDuration(spec.durationSeconds);
  return shown === null ? time : `${shown}, ${time}`;
}
