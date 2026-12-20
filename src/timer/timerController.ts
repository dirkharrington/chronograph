import {
  type LateRing,
  type MissedTimer,
  type TimerEvent,
  type TimerSpec,
  type TimerState,
  lateRingAt,
  progress,
  remainingMs,
  restoreTimer,
  timerReducer,
} from '../domain/timerMachine';
import type { Clock, Scheduler, VisibilitySource } from '../platform/types';
import type { AppStorage } from '../storage/appStorage';
import { activeKey } from '../storage/keys';

export interface TimerView {
  readonly state: TimerState;
  readonly remainingMs: number; // updated once per displayed second while visible
  readonly progress: number; // 0..1
  readonly missed: MissedTimer | null;
  readonly lateRing: LateRing | null; // set with the ringing state; never persisted (design 3.3)
}

export interface TimerActions {
  start(timer: TimerSpec): void;
  pause(): void;
  resume(): void;
  togglePause(): void;
  reset(): void;
  stop(): void;
  addMinute(): void;
  /** Change the time left of a running or paused timer by deltaMs (contract 1.10.0). True when the state changed. */
  adjust(deltaMs: number): boolean;
  /** Remove the name from a running or paused timer (contract 1.11.0, B22). True when the state changed. */
  clearLabel(): boolean;
  dismissMissed(): void;
}

export interface TimerController extends TimerActions {
  getSnapshot(): TimerView;
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

const SECOND_MS = 1000;
// The largest delay setTimeout accepts (2^31 - 1 ms). The rebase in restoreTimer and tick already keeps the delay near
// segmentMs, so this clamp is only defence in depth (design 3.3).
const MAX_TIMEOUT_MS = 2_147_483_647;

export function createTimerController(deps: {
  clock: Clock;
  scheduler: Scheduler;
  visibility: VisibilitySource;
  storage: AppStorage;
  onRingStart: (timer: TimerSpec, endedAtMs: number) => void;
  onRingStop: () => void;
}): TimerController {
  const { clock, scheduler, visibility, storage } = deps;
  const listeners = new Set<() => void>();
  let deadlineHandle: number | null = null;
  let displayHandle: number | null = null;

  const persisted = storage.read(activeKey);
  const bootNow = clock.now();
  const restored = restoreTimer(persisted, bootNow);
  let state: TimerState = restored.state;
  let lateRing: LateRing | null = lateRingAt(state, bootNow);
  let missed: MissedTimer | null = restored.missed;

  function buildView(): TimerView {
    const now = clock.now();
    return {
      state,
      remainingMs: remainingMs(state, now),
      progress: progress(state, now),
      missed,
      lateRing,
    };
  }
  let snapshot = buildView();

  // Publishes a new snapshot only when something visible changed. remainingMs moves on every call, so it is compared
  // in whole displayed seconds (ceil, as the countdown shows it): this keeps useSyncExternalStore to a render a second.
  function refresh(): void {
    const rem = remainingMs(state, clock.now());
    if (
      snapshot.state === state &&
      snapshot.missed === missed &&
      snapshot.lateRing === lateRing &&
      Math.ceil(snapshot.remainingMs / SECOND_MS) === Math.ceil(rem / SECOND_MS)
    ) {
      return;
    }
    snapshot = buildView();
    for (const listener of [...listeners]) listener();
  }

  function clearDeadline(): void {
    if (deadlineHandle !== null) scheduler.clearTimeout(deadlineHandle);
    deadlineHandle = null;
  }

  function clearDisplay(): void {
    if (displayHandle !== null) scheduler.clearTimeout(displayHandle);
    displayHandle = null;
  }

  /** Re-armed only when the state changes (or the timeout fired early): never from the display tick. */
  function armDeadline(): void {
    clearDeadline();
    if (state.status !== 'running') return;
    const delay = Math.min(Math.max(state.endsAtMs - clock.now(), 0), MAX_TIMEOUT_MS);
    deadlineHandle = scheduler.setTimeout(onDeadline, delay);
  }

  // Chained to the next whole second of the time left, so the shown digit flips on the boundary rather than drifting.
  // Not armed while hidden: the deadline timeout still rings, and the wake tick repaints on return.
  function armDisplay(): void {
    clearDisplay();
    if (state.status !== 'running' || !visibility.isVisible()) return;
    const rem = remainingMs(state, clock.now());
    displayHandle = scheduler.setTimeout(onDisplayTick, rem % SECOND_MS || SECOND_MS);
  }

  function persist(value: TimerState): void {
    // Idle has no v1 payload: it is persisted by removing the key, never by writing it.
    if (value.status === 'idle') storage.remove(activeKey);
    else storage.write(activeKey, value);
  }

  /** A throwing alarm must not stop persistence or re-arming. */
  function guarded(callback: () => void): void {
    try {
      callback();
    } catch {
      // ignored on purpose
    }
  }

  function notifyRing(prev: TimerState, next: TimerState): void {
    if (prev.status === 'ringing') guarded(() => deps.onRingStop());
    if (next.status === 'ringing') {
      const { timer, endedAtMs } = next;
      guarded(() => deps.onRingStart(timer, endedAtMs));
    }
  }

  // lateRing is set here, before refresh(), so the published snapshot carries it together with the new state.
  function commit(next: TimerState, shouldPersist: boolean): void {
    const prev = state;
    if (next !== prev) {
      state = next;
      if (next.status !== 'ringing') lateRing = null;
      else if (prev.status !== 'ringing' || prev.endedAtMs !== next.endedAtMs) {
        lateRing = lateRingAt(next, clock.now());
      }
      if (shouldPersist) persist(next);
      notifyRing(prev, next);
      armDeadline();
    }
    // Runs even when the state object is unchanged: this is how the chained display tick re-arms itself.
    armDisplay();
    refresh();
  }

  function tick(): void {
    commit(timerReducer(state, { type: 'tick', now: clock.now() }), true);
  }

  function onDisplayTick(): void {
    displayHandle = null;
    tick();
  }

  function onDeadline(): void {
    deadlineHandle = null;
    tick();
    // Fired early (delay was clamped to the timeout maximum): wait for the remainder instead of spinning.
    if (state.status === 'running' && deadlineHandle === null) armDeadline();
  }

  function dispatch(event: TimerEvent): void {
    commit(timerReducer(state, event), true);
  }

  // Boot: a restored state that differs from what was stored (ringing, or missed -> idle) is persisted.
  if (state !== persisted) persist(state);
  if (state.status === 'ringing') {
    const { timer, endedAtMs } = state;
    guarded(() => deps.onRingStart(timer, endedAtMs));
  }
  armDeadline();
  armDisplay();

  // An immediate tick on wake catches up after sleep or a throttled background tab (design 3.3).
  const stopWake = visibility.onWake(tick);
  const stopExternal = storage.onExternalChange(activeKey, (value) => {
    const adopted = restoreTimer(value, clock.now());
    missed = adopted.missed;
    commit(adopted.state, false); // never written back: no echo loop between tabs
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
      stopExternal();
      listeners.clear();
    },
    start(timer) {
      missed = null;
      dispatch({ type: 'start', timer, now: clock.now() });
    },
    pause: () => dispatch({ type: 'pause', now: clock.now() }),
    resume: () => dispatch({ type: 'resume', now: clock.now() }),
    togglePause() {
      if (state.status === 'running') dispatch({ type: 'pause', now: clock.now() });
      else dispatch({ type: 'resume', now: clock.now() });
    },
    reset: () => dispatch({ type: 'reset' }),
    stop: () => dispatch({ type: 'stop' }),
    addMinute: () => dispatch({ type: 'addMinute', now: clock.now() }),
    adjust(deltaMs) {
      const before = state;
      dispatch({ type: 'adjust', deltaMs, now: clock.now() });
      return state !== before;
    },
    clearLabel() {
      const before = state;
      dispatch({ type: 'clearLabel' });
      return state !== before;
    },
    dismissMissed() {
      missed = null;
      refresh();
    },
  };
}
