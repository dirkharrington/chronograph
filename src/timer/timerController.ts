import {
  type MissedTimer,
  type TimerEvent,
  type TimerSpec,
  type TimerState,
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
}

export interface TimerActions {
  start(timer: TimerSpec): void;
  pause(): void;
  resume(): void;
  togglePause(): void;
  reset(): void;
  stop(): void;
  addMinute(): void;
  dismissMissed(): void;
}

export interface TimerController extends TimerActions {
  getSnapshot(): TimerView;
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

const SECOND_MS = 1000;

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
  const restored = restoreTimer(persisted, clock.now());
  let state: TimerState = restored.state;
  let missed: MissedTimer | null = restored.missed;

  function buildView(): TimerView {
    const now = clock.now();
    return { state, remainingMs: remainingMs(state, now), progress: progress(state, now), missed };
  }
  let snapshot = buildView();

  function refresh(): void {
    const rem = remainingMs(state, clock.now());
    if (
      snapshot.state === state &&
      snapshot.missed === missed &&
      Math.ceil(snapshot.remainingMs / SECOND_MS) === Math.ceil(rem / SECOND_MS)
    ) {
      return;
    }
    snapshot = buildView();
    for (const listener of [...listeners]) listener();
  }

  function clearTimers(): void {
    if (deadlineHandle !== null) scheduler.clearTimeout(deadlineHandle);
    if (displayHandle !== null) scheduler.clearTimeout(displayHandle);
    deadlineHandle = null;
    displayHandle = null;
  }

  function arm(): void {
    clearTimers();
    if (state.status !== 'running') return;
    const now = clock.now();
    deadlineHandle = scheduler.setTimeout(tick, state.endsAtMs - now);
    if (visibility.isVisible()) {
      const rem = remainingMs(state, now);
      displayHandle = scheduler.setTimeout(tick, rem % SECOND_MS || SECOND_MS);
    }
  }

  function persist(value: TimerState): void {
    // Idle has no v1 payload: it is persisted by removing the key, never by writing it.
    if (value.status === 'idle') storage.remove(activeKey);
    else storage.write(activeKey, value);
  }

  function commit(next: TimerState, shouldPersist: boolean): void {
    const prev = state;
    if (next !== prev) {
      state = next;
      if (prev.status === 'ringing') deps.onRingStop();
      if (next.status === 'ringing') deps.onRingStart(next.timer, next.endedAtMs);
      if (shouldPersist) persist(next);
    }
    arm();
    refresh();
  }

  function tick(): void {
    commit(timerReducer(state, { type: 'tick', now: clock.now() }), true);
  }

  function dispatch(event: TimerEvent): void {
    commit(timerReducer(state, event), true);
  }

  // Boot: a restored state that differs from what was stored (ringing, or missed -> idle) is persisted.
  if (state.status === 'ringing') deps.onRingStart(state.timer, state.endedAtMs);
  if (state !== persisted) persist(state);
  arm();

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
      clearTimers();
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
    dismissMissed() {
      missed = null;
      refresh();
    },
  };
}
