export interface TimerSpec {
  readonly label: string | null;
  readonly durationSeconds: number;
}

export type TimerState =
  | { readonly status: 'idle' }
  | {
      readonly status: 'running';
      readonly timer: TimerSpec;
      readonly endsAtMs: number;
      readonly segmentMs: number;
    }
  | {
      readonly status: 'paused';
      readonly timer: TimerSpec;
      readonly remainingMs: number;
      readonly segmentMs: number;
    }
  | { readonly status: 'ringing'; readonly timer: TimerSpec; readonly endedAtMs: number };

export type TimerEvent =
  | { readonly type: 'start'; readonly timer: TimerSpec; readonly now: number }
  | { readonly type: 'pause'; readonly now: number }
  | { readonly type: 'resume'; readonly now: number }
  | { readonly type: 'reset' }
  | { readonly type: 'stop' }
  | { readonly type: 'tick'; readonly now: number }
  | { readonly type: 'addMinute'; readonly now: number }
  | { readonly type: 'adjust'; readonly deltaMs: number; readonly now: number }
  | { readonly type: 'clearLabel' };

/** The state of a timer that exists; 'idle' means no timers and is never an item of a TimerSet (contract 2.0.0). */
export type ActiveTimerState = Exclude<TimerState, { status: 'idle' }>;

const IDLE = { status: 'idle' } as const;

/** A running timer may end at most segmentMs + this far from now before it is rebased (T2, ASVS 5.1.4). */
export const CLOCK_SKEW_TOLERANCE_MS = 1_000;

/** A ring started more than this after the timer's end is late (design 3.3, contract 1.7.0). */
export const LATE_RING_THRESHOLD_MS = 60_000;

export interface LateRing {
  readonly endedAtMs: number;
  readonly ringStartedAtMs: number;
}

/** Late-ring rule: ringing and now - endedAtMs strictly greater than the threshold; else null. */
export function lateRingAt(state: TimerState, now: number): LateRing | null {
  if (state.status !== 'ringing') return null;
  // A negative age (clock stepped back) means the ring began before the end, so it is not late.
  if (now < state.endedAtMs || now - state.endedAtMs <= LATE_RING_THRESHOLD_MS) return null;
  return { endedAtMs: state.endedAtMs, ringStartedAtMs: now };
}

type RunningState = Extract<TimerState, { status: 'running' }>;

/** Rebase a running timer whose deadline is implausibly far away to now + segmentMs; else the same object. */
function clampRunning(state: RunningState, now: number): RunningState {
  if (state.endsAtMs - now <= state.segmentMs + CLOCK_SKEW_TOLERANCE_MS) return state;
  return { ...state, endsAtMs: now + state.segmentMs };
}
const ADD_MINUTE_MS = 60_000;

/** Step of the CountdownBlock "+1 min" and "-1 min" buttons (contract 1.10.0, B1). */
export const ADJUST_STEP_MS = 60_000;
/** Longest segment an adjustment may produce: the parser's 24 h cap. */
export const MAX_SEGMENT_MS = 86_400_000;
/** A negative adjustment never leaves less than this remaining. */
export const MIN_ADJUSTED_REMAINING_MS = 1_000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function pausedAtFull(timer: TimerSpec): TimerState {
  const full = timer.durationSeconds * 1000;
  return { status: 'paused', timer, remainingMs: full, segmentMs: full };
}

type AdjustableState = Extract<TimerState, { status: 'running' | 'paused' }>;

/** Remaining time of a running or paused state, as the reducer sees it. */
function adjustableRemaining(state: AdjustableState, now: number): number {
  return state.status === 'running'
    ? clamp(state.endsAtMs - now, 0, state.segmentMs)
    : state.remainingMs;
}

/** The part of deltaMs that fits: capped by the 24 h segment going up, and by 1 s remaining going down. */
function appliedDelta(deltaMs: number, segmentMs: number, remaining: number): number {
  return deltaMs > 0
    ? Math.min(deltaMs, Math.max(MAX_SEGMENT_MS - segmentMs, 0))
    : -Math.min(-deltaMs, Math.max(remaining - MIN_ADJUSTED_REMAINING_MS, 0));
}

function adjustState(state: AdjustableState, deltaMs: number, now: number): TimerState {
  if (!Number.isSafeInteger(deltaMs)) return state;
  const remaining = adjustableRemaining(state, now);
  if (state.status === 'running' && remaining === 0) return state;
  const applied = appliedDelta(deltaMs, state.segmentMs, remaining);
  if (applied === 0) return state;
  const segmentMs = state.segmentMs + applied;
  return state.status === 'running'
    ? { ...state, endsAtMs: now + remaining + applied, segmentMs }
    : { ...state, remainingMs: remaining + applied, segmentMs };
}

/**
 * Whether a button dispatching adjust(deltaMs) is enabled (contract 1.10.0). remainingMs is the view's remainingMs.
 * The reducer does not call this: it clamps on its own.
 */
export function canAdjust(state: TimerState, remainingMs: number, deltaMs: number): boolean {
  if (state.status !== 'running' && state.status !== 'paused') return false;
  if (!Number.isSafeInteger(deltaMs) || deltaMs === 0) return false;
  if (state.status === 'running' && remainingMs <= 0) return false;
  return deltaMs > 0 ? state.segmentMs + deltaMs <= MAX_SEGMENT_MS : remainingMs > -deltaMs;
}

/** Whether the CountdownBlock shows "Clear label" and clearLabel would change the state (contract 1.11.0, B22). */
export function canClearLabel(state: TimerState): boolean {
  return (state.status === 'running' || state.status === 'paused') && state.timer.label !== null;
}

/** Removes the name from a running or paused timer and changes nothing else (contract 1.11.0, B22). */
function clearLabelState(state: TimerState): TimerState {
  if (!canClearLabel(state) || (state.status !== 'running' && state.status !== 'paused'))
    return state;
  return { ...state, timer: { ...state.timer, label: null } };
}

/** Transition table: design doc section 3.2. Ignored events return the SAME state object. */
export function timerReducer(state: TimerState, event: TimerEvent): TimerState {
  if (event.type === 'start') {
    const segmentMs = event.timer.durationSeconds * 1000;
    return { status: 'running', timer: event.timer, endsAtMs: event.now + segmentMs, segmentMs };
  }
  switch (state.status) {
    case 'idle':
      return state;
    case 'running':
      switch (event.type) {
        case 'pause':
          return {
            status: 'paused',
            timer: state.timer,
            remainingMs: clamp(state.endsAtMs - event.now, 0, state.segmentMs),
            segmentMs: state.segmentMs,
          };
        case 'reset':
          return pausedAtFull(state.timer);
        case 'stop':
          return IDLE;
        case 'adjust':
          return adjustState(state, event.deltaMs, event.now);
        case 'clearLabel':
          return clearLabelState(state);
        case 'tick':
          // endedAtMs keeps the scheduled end, not the tick time, so a late tick still reports when it really ended.
          return event.now >= state.endsAtMs
            ? { status: 'ringing', timer: state.timer, endedAtMs: state.endsAtMs }
            : clampRunning(state, event.now);
        default:
          return state;
      }
    case 'paused':
      switch (event.type) {
        case 'adjust':
          return adjustState(state, event.deltaMs, event.now);
        case 'clearLabel':
          return clearLabelState(state);
        case 'resume':
          return {
            status: 'running',
            timer: state.timer,
            endsAtMs: event.now + state.remainingMs,
            segmentMs: state.segmentMs,
          };
        case 'reset':
          return pausedAtFull(state.timer);
        case 'stop':
          return IDLE;
        default:
          return state;
      }
    case 'ringing':
      switch (event.type) {
        case 'stop':
          return IDLE;
        case 'addMinute':
          // A fresh one-minute segment (not the original length) so elapsed progress restarts at 0.
          return {
            status: 'running',
            timer: state.timer,
            endsAtMs: event.now + ADD_MINUTE_MS,
            segmentMs: ADD_MINUTE_MS,
          };
        default:
          return state;
      }
  }
}

/** clamp(endsAtMs - now, 0, segmentMs) when running; remainingMs when paused; 0 when ringing; 0 when idle. */
export function remainingMs(state: TimerState, now: number): number {
  switch (state.status) {
    case 'running':
      return clamp(state.endsAtMs - now, 0, state.segmentMs);
    case 'paused':
      return state.remainingMs;
    default:
      return 0;
  }
}

/** Elapsed fraction of the current segment, 0..1 (idle 0, ringing 1). */
export function progress(state: TimerState, now: number): number {
  switch (state.status) {
    case 'idle':
      return 0;
    case 'ringing':
      return 1;
    default:
      return 1 - remainingMs(state, now) / state.segmentMs;
  }
}

/** Boot-time restore policy (ADR 0002). */
export const RESTORE_RING_WINDOW_MS = 3_600_000;

export interface MissedTimer {
  readonly timer: TimerSpec;
  readonly endedAtMs: number;
}

export type RestoreResult =
  | { readonly state: TimerState; readonly missed: null }
  | { readonly state: { readonly status: 'idle' }; readonly missed: MissedTimer };

/**
 * A running timer already past its end rings if it ended within RESTORE_RING_WINDOW_MS, so a reload soon after the end
 * never swallows an alarm; older than that, it comes back idle with a dismissable "missed" note instead of a stale
 * alarm. The window is for restores only: a live tab that slept rings on wake through tick, however late.
 * A running timer still in the future is rebased like a tick would, since stored or adopted values are not trusted.
 */
export function restoreTimer(persisted: TimerState, now: number): RestoreResult {
  if (persisted.status === 'running' && persisted.endsAtMs <= now) {
    const endedAtMs = persisted.endsAtMs;
    if (now - endedAtMs <= RESTORE_RING_WINDOW_MS) {
      return { state: { status: 'ringing', timer: persisted.timer, endedAtMs }, missed: null };
    }
    return { state: IDLE, missed: { timer: persisted.timer, endedAtMs } };
  }
  if (persisted.status === 'running') return { state: clampRunning(persisted, now), missed: null };
  return { state: persisted, missed: null };
}
