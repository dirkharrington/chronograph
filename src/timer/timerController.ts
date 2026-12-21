import { recentKey } from '../domain/recents';
import {
  type ActiveTimerState,
  type LateRing,
  type TimerEvent,
  type TimerSpec,
  lateRingAt,
  progress,
  remainingMs,
  restoreTimer,
} from '../domain/timerMachine';
import {
  MAX_TIMERS,
  type ActiveTimer,
  type MissedEntry,
  type TimerSet,
  addTimer,
  legacyTimerId,
  mergeTimers,
  nextDeadline,
  restoreTimers,
  ringingTimers,
  tickTimers,
  updateTimer,
} from '../domain/timerSet';
import type { Clock, IdFactory, Scheduler, VisibilitySource } from '../platform/types';
import type { AppStorage } from '../storage/appStorage';
import { activeKey, timersKey } from '../storage/keys';

export type { RingingTimer } from '../alerts/alarm';
import type { RingingTimer } from '../alerts/alarm';

/**
 * One timer. Referentially stable: the same object until this timer's state, lateRing or displayed second changes,
 * whatever the other timers do, so a memoised tile renders only for itself (contract 2.0.0).
 */
export interface TimerView {
  readonly id: string;
  readonly state: ActiveTimerState;
  readonly remainingMs: number; // updated once per displayed second while visible
  readonly progress: number; // 0..1
  readonly lateRing: LateRing | null; // set with the ringing state; never persisted (design 3.3)
}

export interface TimersSnapshot {
  readonly timers: readonly TimerView[];
  readonly missed: readonly MissedEntry[];
  readonly refusedStarts: number;
  readonly lastDropAtMs: number | null;
  readonly newerVersionOwnsTimers: boolean;
}

export type StartResult =
  | { readonly status: 'started'; readonly id: string }
  | { readonly status: 'duplicate'; readonly id: string }
  | { readonly status: 'full' };

/** An accidental repeat of a start within this long is ignored (contract 2.0.0). */
export const DUPLICATE_START_MS = 1_000;
/** How long after a start a list from another tab without that timer is treated as a lost race (ADR 0012). */
export const START_GUARD_MS = 2_000;

export interface TimerActions {
  start(timer: TimerSpec): StartResult;
  pause(id: string): void;
  resume(id: string): void;
  togglePause(id: string): void;
  reset(id: string): void;
  stop(id: string): void;
  stopRinging(ids: readonly string[]): void;
  addMinute(id: string): void;
  /** Change the time left of a running or paused timer by deltaMs (contract 1.10.0). True when the state changed. */
  adjust(id: string, deltaMs: number): boolean;
  /** Remove the name from a running or paused timer (contract 1.11.0, B22). True when the state changed. */
  clearLabel(id: string): boolean;
  dismissMissed(id: string): void;
}

export interface TimerController extends TimerActions {
  getSnapshot(): TimersSnapshot;
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

const SECOND_MS = 1000;
// The largest delay setTimeout accepts (2^31 - 1 ms). The rebase in restoreTimer and tick already keeps the delay near
// segmentMs, so this clamp is only defence in depth (design 3.3).
const MAX_TIMEOUT_MS = 2_147_483_647;

type EventForTimer = Exclude<TimerEvent, { type: 'start' }>;

const NO_TIMERS: readonly TimerView[] = [];
const NO_MISSED: readonly MissedEntry[] = [];

function sameSet(a: TimerSet, b: TimerSet): boolean {
  return mergeTimers(a, b) === a;
}

function sameRinging(a: readonly RingingTimer[], b: readonly RingingTimer[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (item, i) =>
        item.id === b[i]!.id &&
        item.timer.label === b[i]!.timer.label &&
        item.timer.durationSeconds === b[i]!.timer.durationSeconds,
    )
  );
}

export function createTimerController(deps: {
  clock: Clock;
  scheduler: Scheduler;
  visibility: VisibilitySource;
  storage: AppStorage;
  newId: IdFactory;
  onRingingChange: (ringing: readonly RingingTimer[]) => void;
  /** Temporary (B16d to B16j): 1 keeps the replace-on-start behaviour of 1.21.0. */
  capacity?: 1 | 4;
}): TimerController {
  const { clock, scheduler, visibility, storage } = deps;
  const capacity = deps.capacity ?? MAX_TIMERS;
  const listeners = new Set<() => void>();
  let deadlineHandle: number | null = null;
  let displayHandle: number | null = null;

  let set: TimerSet = [];
  let lateRings = new Map<string, LateRing | null>();
  let missed: readonly MissedEntry[] = NO_MISSED;
  let refusedStarts = 0;
  let lastDropAtMs: number | null = null;
  let newerOwns = false;
  let ringing: readonly RingingTimer[] = [];
  // Every id this tab started in the last START_GUARD_MS, with the start time, in start order.
  const recentStarts = new Map<string, number>();
  let lastStart: { readonly key: string; readonly id: string } | null = null;
  let lastStartAtMs = 0;
  let starting = false;

  let snapshot: TimersSnapshot = {
    timers: NO_TIMERS,
    missed: NO_MISSED,
    refusedStarts: 0,
    lastDropAtMs: null,
    newerVersionOwnsTimers: false,
  };

  function clearDeadline(): void {
    if (deadlineHandle !== null) scheduler.clearTimeout(deadlineHandle);
    deadlineHandle = null;
  }

  function clearDisplay(): void {
    if (displayHandle !== null) scheduler.clearTimeout(displayHandle);
    displayHandle = null;
  }

  /** One deadline for the whole set, at the earliest end. Re-armed only when the set changes (or fired early). */
  function armDeadline(): void {
    clearDeadline();
    const next = nextDeadline(set);
    if (next === null) return;
    const delay = Math.min(Math.max(next - clock.now(), 0), MAX_TIMEOUT_MS);
    deadlineHandle = scheduler.setTimeout(onDeadline, delay);
  }

  // Chained to the nearest whole second of any running timer, so each shown digit flips on its own boundary.
  // Not armed while hidden: the deadline timeout still rings, and the wake tick repaints on return.
  function armDisplay(): void {
    clearDisplay();
    if (!visibility.isVisible()) return;
    const now = clock.now();
    let nearest: number | null = null;
    for (const { state } of set) {
      if (state.status !== 'running') continue;
      const wait = remainingMs(state, now) % SECOND_MS || SECOND_MS;
      if (nearest === null || wait < nearest) nearest = wait;
    }
    if (nearest !== null) displayHandle = scheduler.setTimeout(onDisplayTick, nearest);
  }

  /** A throwing alarm must not stop persistence or re-arming. */
  function guarded(callback: () => void): void {
    try {
      callback();
    } catch {
      // ignored on purpose
    }
  }

  function buildSnapshot(): TimersSnapshot {
    const now = clock.now();
    let changed = snapshot.timers.length !== set.length;
    const views = set.map((item, i) => {
      const rem = remainingMs(item.state, now);
      const lateRing = lateRings.get(item.id) ?? null;
      const old = snapshot.timers[i];
      if (
        old !== undefined &&
        old.id === item.id &&
        old.state === item.state &&
        old.lateRing === lateRing &&
        Math.ceil(old.remainingMs / SECOND_MS) === Math.ceil(rem / SECOND_MS)
      ) {
        return old;
      }
      changed = true;
      return {
        id: item.id,
        state: item.state,
        remainingMs: rem,
        progress: progress(item.state, now),
        lateRing,
      };
    });
    const timers = changed ? (views.length === 0 ? NO_TIMERS : views) : snapshot.timers;
    if (
      timers === snapshot.timers &&
      missed === snapshot.missed &&
      refusedStarts === snapshot.refusedStarts &&
      lastDropAtMs === snapshot.lastDropAtMs &&
      newerOwns === snapshot.newerVersionOwnsTimers
    ) {
      return snapshot;
    }
    return {
      timers,
      missed,
      refusedStarts,
      lastDropAtMs,
      newerVersionOwnsTimers: newerOwns,
    };
  }

  // Publishes a new snapshot only when something visible changed. remainingMs moves on every call, so it is compared in
  // whole displayed seconds (ceil, as the countdown shows it): this keeps useSyncExternalStore to a render a second.
  function refresh(): void {
    const next = buildSnapshot();
    if (next === snapshot) return;
    snapshot = next;
    for (const listener of [...listeners]) listener();
  }

  /** Makes `next` the held set: lateRing per id (design 3.3), the ring callback, then the timeouts. Does not notify. */
  function adopt(next: TimerSet, now: number): void {
    const previous = set;
    const nextLate = new Map<string, LateRing | null>();
    for (const item of next) {
      const state = item.state;
      if (state.status !== 'ringing') {
        nextLate.set(item.id, null);
        continue;
      }
      const old = previous.find((p) => p.id === item.id)?.state;
      if (old !== undefined && old.status === 'ringing' && old.endedAtMs === state.endedAtMs) {
        nextLate.set(item.id, lateRings.get(item.id) ?? null);
      } else {
        nextLate.set(item.id, lateRingAt(state, now));
      }
    }
    lateRings = nextLate;
    if (starting) lastDropAtMs = null;
    else if (next.length < previous.length) lastDropAtMs = now;
    set = next;
    const rings = ringingTimers(next).map((item) => ({
      id: item.id,
      timer: item.state.timer,
    }));
    if (!sameRinging(ringing, rings)) {
      ringing = rings;
      guarded(() => {
        deps.onRingingChange(rings);
      });
    }
    if (next !== previous) armDeadline();
    armDisplay();
  }

  function writeSet(value: TimerSet): void {
    if (value.length === 0) storage.remove(timersKey);
    else storage.write(timersKey, value);
  }

  /**
   * The one read path (ADR 0012): the stored list, restored and merged with the held one, with chronograph.active
   * imported and the start guard applied. Returns the base set to apply an action to, the set as stored, and whether
   * the guard re-added a timer. While a newer version owns the key nothing is read, written or imported.
   */
  function readAll(now: number): { base: TimerSet; stored: TimerSet; guardAdded: boolean } {
    const wasOwned = newerOwns;
    newerOwns = storage.ownedByNewer(timersKey);
    if (newerOwns) return { base: set, stored: set, guardAdded: false };
    const held = set;
    const stored = storage.read(timersKey);
    const heldIds = new Set(held.map((item) => item.id));
    const restored = restoreTimers(stored, now, heldIds);
    addMissed(restored.missed);
    let base = mergeTimers(held, restored.timers);
    let storedNow: TimerSet = stored;

    const legacy = storage.read(activeKey);
    if (legacy.status !== 'idle') {
      const id = legacyTimerId(legacy);
      const existing = base.find((item) => item.id === id);
      if (existing !== undefined) {
        const a = existing.state.timer;
        if (a.label === legacy.timer.label && a.durationSeconds === legacy.timer.durationSeconds) {
          storage.remove(activeKey);
        }
      } else if (base.length < MAX_TIMERS) {
        const result = restoreTimer(legacy, now);
        if (result.missed === null) {
          base = [...base, { id, state: result.state as ActiveTimerState }];
          writeSet(base);
          storedNow = base;
        } else {
          addMissed([{ id, ...result.missed }]);
        }
        storage.remove(activeKey);
      }
    }

    let guardAdded = false;
    if (wasOwned) {
      // The newer version's value is gone: the timers kept in memory meanwhile are saved again, not dropped.
      const kept = held.filter((item) => !base.some((other) => other.id === item.id));
      if (kept.length > 0) {
        base = [...base, ...kept].slice(0, MAX_TIMERS);
        guardAdded = true;
      }
    }
    for (const [id, startedAt] of [...recentStarts]) {
      // Expired after the window, or when the wall clock stepped back past the start (a negative age never ends).
      if (now < startedAt || now - startedAt >= START_GUARD_MS) {
        recentStarts.delete(id);
        continue;
      }
      if (base.some((item) => item.id === id)) continue;
      // Every recent start is held: a stop, Stop all or a replace in this tab removes it from the recent starts first,
      // and a read either re-adds it or refuses it, so the held set always has it here.
      const mine = held.find((item) => item.id === id) as ActiveTimer;
      if (base.length < capacity) {
        base = [...base, mine];
        guardAdded = true;
      } else {
        refusedStarts += 1;
        recentStarts.delete(id);
      }
    }
    return { base, stored: storedNow, guardAdded };
  }

  function addMissed(entries: readonly MissedEntry[]): void {
    const fresh = entries.filter((entry) => !missed.some((m) => m.id === entry.id));
    if (fresh.length > 0) missed = [...missed, ...fresh];
  }

  /**
   * Every change and every read goes through here, synchronously: re-read, apply one action by id (null: a read only),
   * write what differs, then publish. A read writes only when the guard re-added a timer.
   */
  function process(apply: ((base: TimerSet, now: number) => TimerSet) | null): void {
    const now = clock.now();
    const { base, stored, guardAdded } = readAll(now);
    const next = apply === null ? base : apply(base, now);
    if (!newerOwns && (apply === null ? guardAdded : !sameSet(stored, next))) writeSet(next);
    adopt(next, now);
    starting = false;
    refresh();
  }

  function tick(): void {
    const now = clock.now();
    if (tickTimers(set, now) === set) {
      armDisplay();
      refresh();
      return;
    }
    process((base, at) => tickTimers(base, at));
  }

  function onDisplayTick(): void {
    displayHandle = null;
    tick();
  }

  function onDeadline(): void {
    deadlineHandle = null;
    tick();
    // Fired early (delay was clamped to the timeout maximum): wait for the remainder instead of spinning.
    if (nextDeadline(set) !== null && deadlineHandle === null) armDeadline();
  }

  function onWake(): void {
    const now = clock.now();
    if (tickTimers(set, now) === set) process(null);
    else process((base, at) => tickTimers(base, at));
  }

  /** Applies one event to the timer with this id, on the freshly read set. An unknown id changes nothing. */
  function act(
    id: string,
    build: (state: ActiveTimerState, now: number) => EventForTimer | null,
  ): void {
    const target = id.toLowerCase();
    process((base, now) => {
      const item = base.find((entry) => entry.id === target);
      const event = item === undefined ? null : build(item.state, now);
      return event === null ? base : updateTimer(base, target, event);
    });
  }

  /** Like act, and says whether the timer's state changed. */
  function changes(id: string, event: (now: number) => EventForTimer): boolean {
    let result = false;
    process((base, now) => {
      const next = updateTimer(base, id.toLowerCase(), event(now));
      result = next !== base;
      return next;
    });
    return result;
  }

  // Boot: restore (rebase, ring, missed), import chronograph.active, and write what differs from what was stored.
  process((base) => base);
  // An immediate tick and re-read on wake catches up after sleep or a throttled background tab (design 3.3).
  const stopWake = visibility.onWake(onWake);
  const stopTimers = storage.onExternalChange(timersKey, () => {
    process(null); // the delivered value is ignored: a late event can't roll back a newer write
  });
  const stopActive = storage.onExternalChange(activeKey, () => {
    process(null);
  });

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      clearDeadline();
      clearDisplay();
      stopWake();
      stopTimers();
      stopActive();
      listeners.clear();
    },
    start(timer) {
      let result: StartResult = { status: 'full' };
      process((base, now) => {
        const key = recentKey(timer);
        if (
          capacity !== 1 &&
          lastStart !== null &&
          lastStart.key === key &&
          now - lastStartAtMs < DUPLICATE_START_MS &&
          base.some((item) => item.id === lastStart!.id)
        ) {
          lastStartAtMs = now;
          result = { status: 'duplicate', id: lastStart.id };
          return base;
        }
        const replace = capacity === 1 && base.length === 1;
        if (capacity === 1 ? base.length >= 2 : base.length >= MAX_TIMERS) {
          refusedStarts += 1;
          lastStart = null;
          return base;
        }
        const id = deps.newId().toLowerCase();
        if (replace) recentStarts.delete(base[0]!.id);
        recentStarts.set(id, now);
        lastStart = { key, id };
        lastStartAtMs = now;
        missed = NO_MISSED;
        starting = true;
        result = { status: 'started', id };
        return addTimer(replace ? [] : base, id, timer, now);
      });
      return result;
    },
    pause: (id) => act(id, (_state, now) => ({ type: 'pause', now })),
    resume: (id) => act(id, (_state, now) => ({ type: 'resume', now })),
    togglePause: (id) =>
      act(id, (state, now) =>
        state.status === 'running'
          ? { type: 'pause', now }
          : state.status === 'paused'
            ? { type: 'resume', now }
            : null,
      ),
    reset: (id) => act(id, () => ({ type: 'reset' })),
    stop(id) {
      recentStarts.delete(id.toLowerCase());
      act(id, () => ({ type: 'stop' }));
    },
    stopRinging(ids) {
      const targets = new Set(ids.map((id) => id.toLowerCase()));
      for (const id of targets) recentStarts.delete(id);
      process((base) => {
        let next = base;
        for (const item of base) {
          if (targets.has(item.id) && item.state.status === 'ringing') {
            next = updateTimer(next, item.id, { type: 'stop' });
          }
        }
        return next;
      });
    },
    addMinute: (id) => act(id, (_state, now) => ({ type: 'addMinute', now })),
    adjust: (id, deltaMs) => changes(id, (now) => ({ type: 'adjust', deltaMs, now })),
    clearLabel: (id) => changes(id, () => ({ type: 'clearLabel' })),
    dismissMissed(id) {
      const target = id.toLowerCase();
      if (!missed.some((entry) => entry.id === target)) return;
      missed = missed.filter((entry) => entry.id !== target);
      refresh();
    },
  };
}
