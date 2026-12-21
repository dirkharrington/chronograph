import { toDisplayLabel } from './duration';
import {
  restoreTimer,
  timerReducer,
  type ActiveTimerState,
  type MissedTimer,
  type TimerEvent,
  type TimerSpec,
} from './timerMachine';

/** User decision 2026-12-20. Also TimersV1 maxItems. */
export const MAX_TIMERS = 4;

export interface ActiveTimer {
  readonly id: string;
  readonly state: ActiveTimerState;
}

/** Start order, oldest first. Never reordered, so a timer never moves past another on screen. */
export type TimerSet = readonly ActiveTimer[];

export interface MissedEntry extends MissedTimer {
  readonly id: string;
}

const IDLE_STATE = { status: 'idle' } as const;

/** Appends a freshly started timer; the same set when it is full or already has the id. */
export function addTimer(set: TimerSet, id: string, timer: TimerSpec, now: number): TimerSet {
  if (set.length >= MAX_TIMERS || set.some((item) => item.id === id)) return set;
  const state = timerReducer(IDLE_STATE, { type: 'start', timer, now }) as ActiveTimerState;
  return [...set, { id, state }];
}

/** Applies the event to that item only; a result of idle (stop) removes it; an unknown id changes nothing. */
export function updateTimer(
  set: TimerSet,
  id: string,
  event: Exclude<TimerEvent, { type: 'start' }>,
): TimerSet {
  const index = set.findIndex((item) => item.id === id);
  if (index < 0) return set;
  const current = set[index]!;
  const next = timerReducer(current.state, event);
  if (next === current.state) return set;
  if (next.status === 'idle') return set.filter((_, i) => i !== index);
  return set.map((item, i) => (i === index ? { id, state: next } : item));
}

/** timerReducer tick on every item, so several can start ringing in one call. */
export function tickTimers(set: TimerSet, now: number): TimerSet {
  let changed = false;
  const next = set.map((item) => {
    // A tick never produces idle, so the result is always an active state.
    const state = timerReducer(item.state, { type: 'tick', now }) as ActiveTimerState;
    if (state === item.state) return item;
    changed = true;
    return { id: item.id, state };
  });
  return changed ? next : set;
}

/**
 * restoreTimer on each item. An item that ended more than the ring window ago is listed in `missed` and dropped, unless
 * its id is held: a timer this tab already holds keeps ringing however long it has rung.
 */
export function restoreTimers(
  persisted: TimerSet,
  now: number,
  heldIds: ReadonlySet<string> = new Set<string>(),
): { readonly timers: TimerSet; readonly missed: readonly MissedEntry[] } {
  const missed: MissedEntry[] = [];
  let changed = false;
  const timers: ActiveTimer[] = [];
  for (const item of persisted) {
    const result = restoreTimer(item.state, now);
    if (result.missed === null) {
      // restoreTimer only returns idle with a missed entry, so a null `missed` means an active state.
      const state = result.state as ActiveTimerState;
      if (state !== item.state) changed = true;
      timers.push(state === item.state ? item : { id: item.id, state });
    } else {
      changed = true;
      if (heldIds.has(item.id)) {
        const { timer, endedAtMs } = result.missed;
        timers.push({ id: item.id, state: { status: 'ringing', timer, endedAtMs } });
      } else {
        missed.push({ id: item.id, ...result.missed });
      }
    }
  }
  return { timers: changed ? timers : persisted, missed };
}

function sameState(a: ActiveTimerState, b: ActiveTimerState): boolean {
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  return (
    a.status === b.status &&
    a.timer.label === b.timer.label &&
    a.timer.durationSeconds === b.timer.durationSeconds &&
    x['endsAtMs'] === y['endsAtMs'] &&
    x['remainingMs'] === y['remainingMs'] &&
    x['segmentMs'] === y['segmentMs'] &&
    x['endedAtMs'] === y['endedAtMs']
  );
}

/** `incoming`, but an item equal by value to the held item with the same id keeps the held reference; `held` when all are. */
export function mergeTimers(held: TimerSet, incoming: TimerSet): TimerSet {
  const merged = incoming.map((item) => {
    const old = held.find((h) => h.id === item.id);
    return old !== undefined && sameState(old.state, item.state) ? old : item;
  });
  const same = merged.length === held.length && merged.every((item, i) => item === held[i]);
  return same ? held : merged;
}

function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  }
  return hash;
}

const TWO_POW_48 = 2 ** 48;

/** Deterministic, lower-case UUID-shaped id for a timer imported from chronograph.active (contract 2.0.0). */
export function legacyTimerId(state: ActiveTimerState): string {
  const n =
    state.status === 'running'
      ? state.endsAtMs
      : state.status === 'paused'
        ? state.remainingMs
        : state.endedAtMs;
  const kind = state.status === 'paused' ? 'p' : 't';
  const h = fnv1a(`${kind}|${state.timer.durationSeconds}|${state.timer.label ?? ''}`);
  const safe = Number.isFinite(n) ? Math.floor(n) : 0;
  const t = ((safe % TWO_POW_48) + TWO_POW_48) % TWO_POW_48;
  return `${h.toString(16).padStart(8, '0')}-0000-4000-8000-${t.toString(16).padStart(12, '0')}`;
}

/** The smallest endsAtMs of the running items; null with none running. */
export function nextDeadline(set: TimerSet): number | null {
  let earliest: number | null = null;
  for (const { state } of set) {
    if (state.status === 'running' && (earliest === null || state.endsAtMs < earliest)) {
      earliest = state.endsAtMs;
    }
  }
  return earliest;
}

/** Sort key of leadTimer: ringing first, then running, then paused; smaller is leading. */
function leadRank(state: ActiveTimerState): readonly [number, number] {
  switch (state.status) {
    case 'ringing':
      return [0, state.endedAtMs];
    case 'running':
      return [1, state.endsAtMs];
    case 'paused':
      return [2, state.remainingMs];
  }
}

/** Ringing that ended first; else running that ends first; else paused with least left; ties take the earlier item. */
export function leadTimer<T extends ActiveTimer>(timers: readonly T[]): T | null {
  let lead: T | null = null;
  let leadKey: readonly [number, number] = [0, 0];
  for (const item of timers) {
    const key = leadRank(item.state);
    if (lead === null || key[0] < leadKey[0] || (key[0] === leadKey[0] && key[1] < leadKey[1])) {
      lead = item;
      leadKey = key;
    }
  }
  return lead;
}

/** The ringing items, by endedAtMs ascending, ties in set order. */
export function ringingTimers<T extends ActiveTimer>(timers: readonly T[]): readonly T[] {
  const rings = timers.filter((item) => item.state.status === 'ringing');
  return rings.sort((a, b) => endedAt(a) - endedAt(b));
}

function endedAt(item: ActiveTimer): number {
  return (item.state as { endedAtMs: number }).endedAtMs;
}

/** Display name per id, unique case-insensitively: "tea", "Tea (2)", "Timer", "Timer (2)". Display only. */
export function timerNames(timers: readonly ActiveTimer[]): ReadonlyMap<string, string> {
  const names = new Map<string, string>();
  const used = new Set<string>();
  for (const { id, state } of timers) {
    const base = toDisplayLabel(state.timer.label) ?? 'Timer';
    let name = base;
    for (let n = 2; used.has(name.toLocaleLowerCase('und')); n++) name = `${base} (${n})`;
    used.add(name.toLocaleLowerCase('und'));
    names.set(id, name);
  }
  return names;
}
