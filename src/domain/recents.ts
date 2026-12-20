import type { IdFactory } from '../platform/types';
import { MAX_LABEL_LENGTH, normaliseLabel } from './duration';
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

// --- Pinned timers (B4, contract 1.13.0, ADR 0009) ---

/** Pinned timers count toward the MAX_RECENTS cards shown; at most this many can be pinned. */
export const MAX_PINNED = MAX_RECENTS;

/** A pinned timer as stored in chronograph.pins. */
export interface SavedTimer {
  readonly id: string;
  readonly label: string | null;
  readonly durationSeconds: number;
}

/** One card on screen. */
export interface RecentCard extends SavedTimer {
  readonly pinned: boolean;
}

/** Both stored lists. `recents` holds unpinned timers only. */
export interface RecentsLists {
  readonly pinned: readonly SavedTimer[];
  readonly recents: readonly RecentTimer[];
}

function matchesPin(pinned: readonly SavedTimer[], item: SavedTimer): boolean {
  const key = recentKey(item);
  return pinned.some((p) => p.id === item.id || recentKey(p) === key);
}

/** All pinned (stored order), then recents matching no pin, cut so there are at most MAX_RECENTS cards. */
export function visibleCards(lists: RecentsLists): readonly RecentCard[] {
  const { pinned, recents } = lists;
  const cards: RecentCard[] = pinned.map((p) => ({
    id: p.id,
    label: p.label,
    durationSeconds: p.durationSeconds,
    pinned: true,
  }));
  for (const r of recents) {
    if (cards.length >= MAX_RECENTS) break;
    if (matchesPin(pinned, r)) continue;
    cards.push({ id: r.id, label: r.label, durationSeconds: r.durationSeconds, pinned: false });
  }
  return cards;
}

function withoutKey(recents: readonly RecentTimer[], key: string): readonly RecentTimer[] {
  return recents.some((r) => recentKey(r) === key)
    ? recents.filter((r) => recentKey(r) !== key)
    : recents;
}

/**
 * A start matching a pin leaves the pin untouched and adds nothing, and drops any unpinned twin (an older tab may have
 * written one). Otherwise it is an ordinary addRecent on a list first cleared of entries that match a pin.
 */
export function recordStart(
  lists: RecentsLists,
  spec: TimerSpec,
  now: number,
  newId: IdFactory,
): RecentsLists {
  const key = recentKey(spec);
  if (lists.pinned.some((p) => recentKey(p) === key)) {
    const recents = withoutKey(lists.recents, key);
    return recents === lists.recents ? lists : { pinned: lists.pinned, recents };
  }
  const clean = lists.recents.filter((r) => !matchesPin(lists.pinned, r));
  return { pinned: lists.pinned, recents: addRecent(clean, spec, now, newId) };
}

/** Appends to the pinned group (earlier pins keep their Alt numbers) and takes the card out of recents. */
export function pinTimer(lists: RecentsLists, id: string): RecentsLists {
  const item = lists.recents.find((r) => r.id === id);
  if (item === undefined || lists.pinned.length >= MAX_PINNED || matchesPin(lists.pinned, item)) {
    return lists;
  }
  const saved: SavedTimer = {
    id: item.id,
    label: item.label,
    durationSeconds: item.durationSeconds,
  };
  return {
    pinned: [...lists.pinned, saved],
    recents: withoutKey(
      lists.recents.filter((r) => r.id !== id),
      recentKey(item),
    ),
  };
}

/** The unpinned card goes to the front of recents, replacing any twin, so it comes back as the newest entry. */
export function unpinTimer(lists: RecentsLists, id: string, now: number): RecentsLists {
  const item = lists.pinned.find((p) => p.id === id);
  if (item === undefined) return lists;
  const key = recentKey(item);
  const entry: RecentTimer = {
    id: item.id,
    label: item.label,
    durationSeconds: item.durationSeconds,
    lastUsedAtMs: now,
  };
  return {
    pinned: lists.pinned.filter((p) => p.id !== id),
    recents: [
      entry,
      ...lists.recents.filter((r) => r.id !== item.id && recentKey(r) !== key),
    ].slice(0, MAX_RECENTS),
  };
}

export function deleteTimer(lists: RecentsLists, id: string): RecentsLists {
  const item = lists.pinned.find((p) => p.id === id);
  if (item !== undefined) {
    return {
      pinned: lists.pinned.filter((p) => p.id !== id),
      recents: withoutKey(lists.recents, recentKey(item)),
    };
  }
  const recents = removeRecent(lists.recents, id);
  return recents === lists.recents ? lists : { pinned: lists.pinned, recents };
}

// --- Rename (B10, contract 1.16.0) ---

/** Keeps the first item of each id and recentKey, in order; the same array when nothing is dropped. */
function dedupe<T extends SavedTimer>(items: readonly T[]): readonly T[] {
  const ids = new Set<string>();
  const keys = new Set<string>();
  const kept = items.filter((item) => {
    const key = recentKey(item);
    if (ids.has(item.id) || keys.has(key)) return false;
    ids.add(item.id);
    keys.add(key);
    return true;
  });
  return kept.length === items.length ? items : kept;
}

function storable(label: string | null): boolean {
  return (
    label === null ||
    (normaliseLabel(label) === label && Array.from(label).length <= MAX_LABEL_LENGTH)
  );
}

/** Gives card `id` the name `label` (null = no name); a collision merges. The same object when nothing changes. */
export function renameTimer(lists: RecentsLists, id: string, label: string | null): RecentsLists {
  if (!storable(label)) return lists;
  const { pinned, recents } = lists;

  const pin = pinned.find((p) => p.id === id);
  if (pin !== undefined) {
    if (pin.label === label) return lists;
    const oldKey = recentKey(pin);
    const newKey = recentKey({ label, durationSeconds: pin.durationSeconds });
    const renamed = pinned.map((p) => (p.id === id ? { ...p, label } : p));
    const kept = recents.filter((r) => {
      const key = recentKey(r);
      return r.id !== id && key !== oldKey && key !== newKey;
    });
    return {
      pinned: dedupe(renamed),
      recents: kept.length === recents.length ? recents : kept,
    };
  }

  const item = recents.find((r) => r.id === id);
  if (item === undefined || matchesPin(pinned, item) || item.label === label) return lists;
  const newKey = recentKey({ label, durationSeconds: item.durationSeconds });
  if (pinned.some((p) => recentKey(p) === newKey)) {
    return { pinned, recents: recents.filter((r) => r.id !== id) };
  }
  return {
    pinned,
    recents: dedupe(recents.map((r) => (r.id === id ? { ...r, label } : r))),
  };
}

// --- Clear (B12, contract 1.17.0) ---

/** Empties the unpinned recents (pins stay, Q44). The same object when there is nothing to clear. */
export function clearRecents(lists: RecentsLists): RecentsLists {
  return lists.recents.length === 0 ? lists : { pinned: lists.pinned, recents: [] };
}
