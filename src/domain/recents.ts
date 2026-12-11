import type { IdFactory } from '../platform/types';
import type { TimerSpec } from './timerMachine';

export const MAX_RECENTS = 10;

export interface RecentTimer {
  readonly id: string; // uuid
  readonly label: string | null;
  readonly durationSeconds: number;
  readonly lastUsedAtMs: number;
}

/** Merge key: lower-cased label (or empty) + duration. */
export function recentKey(spec: TimerSpec): string {
  return `${spec.label?.toLocaleLowerCase('und') ?? ''}|${spec.durationSeconds}`;
}

/** Merge on recentKey (keep id, take new label casing and time), move to front, cap at MAX_RECENTS. */
export function addRecent(
  list: readonly RecentTimer[],
  spec: TimerSpec,
  now: number,
  newId: IdFactory,
): readonly RecentTimer[] {
  const key = recentKey(spec);
  const existing = list.find((item) => recentKey(item) === key);
  const entry: RecentTimer = {
    id: existing?.id ?? newId(),
    label: spec.label,
    durationSeconds: spec.durationSeconds,
    lastUsedAtMs: now,
  };
  return [entry, ...list.filter((item) => item !== existing)].slice(0, MAX_RECENTS);
}

/** Returns the same list (===) when the id is not present. */
export function removeRecent(list: readonly RecentTimer[], id: string): readonly RecentTimer[] {
  return list.some((item) => item.id === id) ? list.filter((item) => item.id !== id) : list;
}
