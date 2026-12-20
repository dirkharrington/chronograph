# Chronograph module contract

- Contract version: **2.0.0** (see `contracts/CHANGELOG.md`)
- Scope: the public TypeScript surface that UI components depend on. Anything not listed here is private to its module and can
  change freely. Changing a signature here is a contract change: bump the version, add a CHANGELOG entry and tell the architect.
- Persisted shapes: `contracts/storage.schema.json`. Asset manifest: `contracts/assets.schema.json`.
- Design rationale: `docs/architecture/chronograph.md`.

Conventions
- Times are integers: `...Ms` = milliseconds, `...Seconds` = seconds, `...AtMs` = epoch milliseconds from `Clock.now()`.
- Every module that touches a browser API takes it as an injected dependency (for 100% coverage without a real browser).
  The only place that reads real globals is `createBrowserServices` (composition root).
- Stores follow the `useSyncExternalStore` shape: `subscribe(listener) => unsubscribe` and `getSnapshot()` returning a
  **referentially stable** value until something changes.
- No module throws for expected conditions (bad input, storage blocked, audio locked). It returns a result or changes a status.

```ts
// ---------------------------------------------------------------------------
// src/domain/duration.ts  (pure)
// ---------------------------------------------------------------------------
export const MAX_INPUT_LENGTH = 80;        // code points; longer input -> 'input-too-long'
/**
 * 2 * MAX_INPUT_LENGTH UTF-16 code units. parseDuration returns 'input-too-long' when input.length exceeds it, before any
 * regex or code-point scan (O(1)); no string over 160 code units can be 80 code points or fewer. Also the command bar's
 * maxLength, which is a typing aid only (browsers count it differently; Safari has counted grapheme clusters).
 */
export const MAX_INPUT_CODE_UNITS = 160;
export const MAX_LABEL_LENGTH = 40;        // code points, after normalisation (an emoji ZWJ sequence counts each code point)
export const MIN_SECONDS = 1;
export const MAX_SECONDS = 86_400;         // 24 h (open question Q11)

export type ParseError =
  | 'empty'            // blank after trimming
  | 'input-too-long'   // > MAX_INPUT_CODE_UNITS code units (checked first), or > MAX_INPUT_LENGTH code points
  | 'no-duration'      // no prefix or suffix parses as a duration
  | 'zero'             // duration rounds to 0 s
  | 'too-long'         // duration > MAX_SECONDS
  | 'label-too-long';  // label > MAX_LABEL_LENGTH after normalisation

export type ParseResult =
  | { ok: true; seconds: number; label: string | null }
  | { ok: false; error: ParseError };

/** Grammar and examples: docs/architecture/chronograph.md "parseDuration grammar". */
export function parseDuration(input: string): ParseResult;

/**
 * Human duration for previews, cards and announcements: 240 -> "4 min", 90 -> "1 min 30 s", 5400 -> "1 h 30 min", 45 -> "45 s".
 * Fractions are floored (90.9 -> "1 min 30 s"). NaN, +/-Infinity and negative values give "0 s". Never throws.
 */
export function formatDuration(seconds: number): string;

/**
 * Countdown digits. Rounds UP to whole seconds: 239_001 -> "4:00", 59_000 -> "0:59", 5_400_000 -> "1:30:00", 0 -> "0:00".
 * NaN, +/-Infinity and negative values give "0:00". Never throws.
 */
export function formatClock(ms: number): string;

/**
 * Normalise a label (design 3.1), in this order:
 * 1. Replace each run of whitespace (JS `\s`) with one space.
 * 2. Remove \p{Cc} (control) and \p{Cf} (format: bidi controls U+202A-202E and U+2066-2069, U+200E/200F, U+061C,
 *    U+200B, U+200C, U+2060, U+00AD, ...), EXCEPT U+200D ZERO WIDTH JOINER and well-formed emoji tag sequences:
 *    U+1F3F4 followed by 1-7 tag characters from U+E0030-E0039 / U+E0061-E007A and ending with U+E007F (subdivision
 *    flags). Stray tag characters are removed. Variation selectors (U+FE0F), skin-tone modifiers and keycap U+20E3 are
 *    not \p{Cf} and are kept.
 * 3. Remove every U+200D that does not have, immediately on BOTH sides, a character that is neither whitespace nor U+200D
 *    (so a leading, trailing, doubled or space-adjacent joiner goes; the joiners inside an emoji ZWJ sequence stay).
 * 4. Collapse whitespace runs to one space again and trim.
 * Returns null for an empty result. Idempotent: normaliseLabel(normaliseLabel(x) ?? '') equals normaliseLabel(x).
 * Linear time (no nested quantifiers). Does not cap the length: parseDuration rejects > MAX_LABEL_LENGTH code points.
 */
export function normaliseLabel(raw: string): string | null;

/**
 * Label made safe for display outside React text (document.title, system notifications). Defence in depth: labels in a
 * TimerSpec are already normalised and capped. null -> null. Otherwise: keep at most the first MAX_INPUT_CODE_UNITS code
 * units (ending on a code-point boundary: a split surrogate pair is dropped), normaliseLabel, and if the result is longer
 * than MAX_LABEL_LENGTH code points, keep the first 39 code points + "…" and normaliseLabel again (removes stray tag
 * characters a cut leaves behind). Result is null or 1..MAX_LABEL_LENGTH code points. Never throws.
 */
export function toDisplayLabel(raw: string | null): string | null;

/** 1.16.0 (B10). A subset of ParseError, so the command bar's messages (ParsePreview) apply unchanged. */
export type LabelError = 'input-too-long' | 'label-too-long';
export type LabelCheck =
  | { readonly ok: true; readonly label: string | null }
  | { readonly ok: false; readonly error: LabelError };
/**
 * 1.16.0 (B10, design 3.4b). The command bar's label rules for a name typed on its own (the Rename field), in this
 * order: raw.length > MAX_INPUT_CODE_UNITS -> 'input-too-long' (O(1), before any scan); more than MAX_INPUT_LENGTH code
 * points -> 'input-too-long'; label = normaliseLabel(raw); null (blank, or only removed characters) -> { ok: true,
 * label: null }; more than MAX_LABEL_LENGTH code points -> 'label-too-long'; otherwise { ok: true, label }.
 * Never reads a duration: "5m" and "tea 4m" are names here. Linear time, never throws. An ok label always passes the
 * recents and pins guards (normaliseLabel(label) === label, 1..MAX_LABEL_LENGTH code points).
 */
export function checkLabel(raw: string): LabelCheck;

// ---------------------------------------------------------------------------
// src/domain/timerMachine.ts  (pure)
// ---------------------------------------------------------------------------
export interface TimerSpec {
  readonly label: string | null;
  readonly durationSeconds: number; // MIN_SECONDS..MAX_SECONDS
}

export type TimerState =
  | { readonly status: 'idle' }
  | { readonly status: 'running'; readonly timer: TimerSpec; readonly endsAtMs: number; readonly segmentMs: number }
  | { readonly status: 'paused'; readonly timer: TimerSpec; readonly remainingMs: number; readonly segmentMs: number }
  | { readonly status: 'ringing'; readonly timer: TimerSpec; readonly endedAtMs: number };

export type TimerEvent =
  | { readonly type: 'start'; readonly timer: TimerSpec; readonly now: number }
  | { readonly type: 'pause'; readonly now: number }
  | { readonly type: 'resume'; readonly now: number }
  | { readonly type: 'reset' }
  | { readonly type: 'stop' }
  | { readonly type: 'tick'; readonly now: number }
  | { readonly type: 'addMinute'; readonly now: number }                        // ringing only: fresh 60 s segment
  | { readonly type: 'adjust'; readonly deltaMs: number; readonly now: number } // 1.10.0, running and paused only (B1)
  | { readonly type: 'clearLabel' };                                             // 1.11.0, running and paused with a label only (B22)

/**
 * 1.10.0 (B1, design 3.2, ADR 0006). Step of the CountdownBlock "+1 min" and "−1 min" buttons: adjust(+/-ADJUST_STEP_MS).
 */
export const ADJUST_STEP_MS = 60_000;
/** 1.10.0. Longest segment an adjustment may produce: MAX_SECONDS * 1000 (24 h, the parser's cap; tested equal). */
export const MAX_SEGMENT_MS = 86_400_000;
/** 1.10.0. A negative adjustment never leaves less than this remaining (unless less already remained: then it is ignored). */
export const MIN_ADJUSTED_REMAINING_MS = 1_000;

/**
 * Allowed excess of endsAtMs - now over segmentMs for a running timer (1.5.0, design 3.2). Covers Date.now() jitter and
 * small NTP steps; one displayed second, so it is never visible.
 */
export const CLOCK_SKEW_TOLERANCE_MS = 1_000;

/**
 * Transition table in the design doc. Ignored events return the SAME state object (===).
 * tick on running (1.5.0): now >= endsAtMs -> ringing (endedAtMs = endsAtMs). Otherwise, if
 * endsAtMs - now > segmentMs + CLOCK_SKEW_TOLERANCE_MS (wall clock set back, or a stored value edited), REBASE: a new
 * running state with the same timer and segmentMs and endsAtMs = now + segmentMs. Otherwise the same object.
 *
 * adjust (1.10.0, B1; design 3.2, ADR 0006). Changes the time left of a running or paused timer by a signed deltaMs and
 * the segment by the SAME amount, so elapsed (segmentMs - remaining) is unchanged and progress stays in 0..1.
 * - Returns the SAME object when: state is idle (with or without a missed note) or ringing (the alert uses addMinute); deltaMs is not
 *   a safe integer or is 0; state is running and its remaining r = clamp(endsAtMs - now, 0, segmentMs) is 0 (the timer
 *   has ended: the next tick rings it); or the applied amount below is 0.
 * - r = the clamped value above when running, remainingMs when paused (now is ignored for paused).
 * - applied = deltaMs > 0 ? min(deltaMs, max(MAX_SEGMENT_MS - segmentMs, 0))
 *                         : -min(-deltaMs, max(r - MIN_ADJUSTED_REMAINING_MS, 0)).
 *   So a negative adjustment that would leave less than MIN_ADJUSTED_REMAINING_MS leaves exactly that (ignored when r <= 1 s)
 *   and a positive one clamps so segmentMs never exceeds MAX_SEGMENT_MS (24 h).
 * - Result: same timer (TimerSpec unchanged: recents, label and Reset's full duration are unaffected),
 *   segmentMs' = segmentMs + applied, r' = r + applied. Running: { running, endsAtMs: now + r', segmentMs' } (this also
 *   rebases a running state whose endsAtMs was beyond the tolerance, since r was clamped). Paused: { paused,
 *   remainingMs: r', segmentMs' }.
 * - Invariants (property-tested): segmentMs' - r' === segmentMs - r; 1_000 <= segmentMs' <= MAX_SEGMENT_MS;
 *   0 <= r' <= segmentMs'; all fields stay integers; activeKey.decode accepts the result unchanged.
 * addMinute is unchanged and still ringing-only; adjust and addMinute never act in the same state.
 *
 * clearLabel (1.11.0, B22; design 3.2). Removes the name from a running or paused timer and changes nothing else.
 * - Exactly when canClearLabel(state): returns a NEW state of the same status with timer = { label: null,
 *   durationSeconds: state.timer.durationSeconds } and every other field (endsAtMs, remainingMs, segmentMs) the same
 *   value. No now: it never rebases and never rings. A running state already past endsAtMs is still cleared; the next
 *   tick rings it, with no label.
 * - Otherwise the SAME object: idle (with or without a missed note; idle holds no timer, and the missed note keeps its
 *   own record), ringing (the alert is modal and the ring has already shown the label in the title flasher and any
 *   notification), and running or paused with label === null.
 * - activeKey.decode accepts the result unchanged (label null is v1-valid).
 */
export function timerReducer(state: TimerState, event: TimerEvent): TimerState;

/**
 * 1.11.0 (B22). Whether the CountdownBlock shows "Clear label" and whether clearLabel would change the state. Pure, never
 * throws. True exactly when state.status is 'running' or 'paused' and state.timer.label !== null.
 */
export function canClearLabel(state: TimerState): boolean;

/**
 * 1.10.0 (B1). Whether a button that dispatches adjust(deltaMs) is enabled. Pure, never throws. remainingMs is the
 * caller's TimerView.remainingMs (the view updates once per displayed second, so this flips with the digits).
 * True only when: state is running or paused; deltaMs is a non-zero safe integer; not (running and remainingMs <= 0); and
 * - deltaMs > 0: state.segmentMs + deltaMs <= MAX_SEGMENT_MS (the whole step fits under 24 h);
 * - deltaMs < 0: remainingMs > -deltaMs (so "−1 min" is disabled at 60 s or less, i.e. whenever the digits show 1:00 or
 *   less; above that the reducer may still clamp to MIN_ADJUSTED_REMAINING_MS, e.g. 60.5 s - 60 s leaves 1 s).
 * The reducer does not call this: it clamps on its own, so a stale enabled button (another tab, a click within the same
 * displayed second) can never take the timer below 1 s or a segment above 24 h.
 */
export function canAdjust(state: TimerState, remainingMs: number, deltaMs: number): boolean;

/** clamp(endsAtMs - now, 0, segmentMs) when running; remainingMs when paused; 0 when ringing; 0 when idle. */
export function remainingMs(state: TimerState, now: number): number;

/** Elapsed fraction of the current segment, 0..1 (idle 0, ringing 1). */
export function progress(state: TimerState, now: number): number;

/** Boot-time restore policy (ADR 0002). */
export const RESTORE_RING_WINDOW_MS = 3_600_000;
export type RestoreResult =
  | { readonly state: TimerState; readonly missed: null }
  | { readonly state: { readonly status: 'idle' }; readonly missed: MissedTimer };
export interface MissedTimer { readonly timer: TimerSpec; readonly endedAtMs: number }
/**
 * Used at boot and for every state adopted from another tab (onExternalChange). In this order:
 * 1. running, endsAtMs <= now: ringing if now - endsAtMs <= RESTORE_RING_WINDOW_MS, otherwise idle + missed.
 * 2. running, endsAtMs - now > segmentMs + CLOCK_SKEW_TOLERANCE_MS: rebased (1.5.0) to a NEW running state with
 *    endsAtMs = now + segmentMs, same timer and segmentMs, missed null. Not rejected: the timer survives a clock that
 *    was set back, and a tampered value can delay the ring by at most segmentMs (<= 24 h), the same as any valid timer.
 * 3. Anything else (running within tolerance, paused, ringing, idle): the SAME object, missed null. Paused needs no
 *    clock check: activeKey.decode already requires remainingMs <= segmentMs, and resume sets endsAtMs = now + remainingMs.
 *    Ringing rings at once whatever endedAtMs says (it only decides lateRingAt and the "Ended at HH:MM" text, 1.7.0).
 * activeKey.decode stays clock-free (no `now`); this is the only place the now-dependent bound is applied on read.
 */
export function restoreTimer(persisted: TimerState, now: number): RestoreResult;

/**
 * Late-ring rule (1.7.0, design 3.3; user decision Q12, 2026-12-11). A ring is LATE when this tab starts it more than
 * LATE_RING_THRESHOLD_MS after the timer's end: ringStartedAtMs - endedAtMs > LATE_RING_THRESHOLD_MS (strictly greater).
 * One rule for every way a tab starts a ring: a live tick (deadline, display or wake), a boot restore, and a ringing state
 * adopted from another tab. 60 s, because (a) it is far above every on-time delay: hidden-tab timer throttling (about
 * 1 s for the un-chained deadline, ADR 0002), Chrome's 1-minute intensive-throttling alignment if it ever applies, and
 * CLOCK_SKEW_TOLERANCE_MS (1 s); and (b) "Ended at HH:MM" has minute resolution, so a ring less than a minute late would
 * show the current or previous minute and tell the user nothing. Invariant (tested):
 * LATE_RING_THRESHOLD_MS > CLOCK_SKEW_TOLERANCE_MS.
 */
export const LATE_RING_THRESHOLD_MS = 60_000;

export interface LateRing {
  readonly endedAtMs: number;        // === state.endedAtMs of the ringing state it belongs to
  readonly ringStartedAtMs: number;  // this tab's clock.now() when it started this ring; minus endedAtMs is > LATE_RING_THRESHOLD_MS
}

/**
 * Pure, never throws. { endedAtMs: state.endedAtMs, ringStartedAtMs: now } when state is 'ringing' and
 * now - state.endedAtMs > LATE_RING_THRESHOLD_MS; otherwise null (not ringing, on time, exactly 60_000 ms late, or an
 * endedAtMs in the future, e.g. a clock set back or an edited stored value).
 */
export function lateRingAt(state: TimerState, now: number): LateRing | null;

/** 2.0.0 (B16). The state of a timer that exists. 'idle' now means "no timers" and is never an item of a TimerSet. */
export type ActiveTimerState = Exclude<TimerState, { status: 'idle' }>;

// ---------------------------------------------------------------------------
// src/domain/timerSet.ts  (pure; 2.0.0, B16, design 3.17, ADR 0012)
// ---------------------------------------------------------------------------
/** User decision 2026-12-20. Also TimersV1 maxItems. */
export const MAX_TIMERS = 4;
export interface ActiveTimer {
  readonly id: string;               // uuid, kept for the timer's life, never reused
  readonly state: ActiveTimerState;
}
/** Start order, oldest first. Never reordered, so a timer never moves past another on screen. */
export type TimerSet = readonly ActiveTimer[];

/**
 * Every function below is pure, never throws, and returns the SAME set (===) when nothing changes; an unchanged item
 * keeps its reference. Per-timer rules are timerReducer's: nothing here repeats them.
 */
/** Appends { id, state: timerReducer(idle, start) }. Same set when it already has MAX_TIMERS items or contains id. */
export function addTimer(set: TimerSet, id: string, timer: TimerSpec, now: number): TimerSet;
/** Applies the event to that item only. A result of idle (stop) removes the item. Unknown id: same set. */
export function updateTimer(set: TimerSet, id: string, event: Exclude<TimerEvent, { type: 'start' }>): TimerSet;
/** timerReducer tick on every item, so several can start ringing in one call. */
export function tickTimers(set: TimerSet, now: number): TimerSet;

export interface MissedEntry extends MissedTimer { readonly id: string }
/**
 * restoreTimer on each item. An item ended more than RESTORE_RING_WINDOW_MS ago is dropped from timers and listed in
 * missed, unless its id is in heldIds: a timer this tab already holds keeps ringing however long it has rung, as a live
 * tab does today (the missed rule is for timers found on reading, not for an alarm left ringing). Default heldIds: none.
 */
export function restoreTimers(
  persisted: TimerSet,
  now: number,
  heldIds?: ReadonlySet<string>,
): { readonly timers: TimerSet; readonly missed: readonly MissedEntry[] };
/** `incoming`, but an item equal by value to the held item with the same id keeps the held reference; `held` itself when all are. */
export function mergeTimers(held: TimerSet, incoming: TimerSet): TimerSet;
/**
 * Id for a timer imported from chronograph.active, which has none, so that every tab derives the same one. Lower case:
 * `${h}-0000-4000-8000-${t}`, where t = (n % 2 ** 48) as 12 hex digits, n = endsAtMs (running), endedAtMs (ringing;
 * equal to endsAtMs of the same run) or remainingMs (paused), and h = 32-bit FNV-1a of
 * `${kind}|${durationSeconds}|${label ?? ''}` as 8 hex digits, kind 'p' for paused and 't' for running or ringing (so a
 * running timer and the ringing state it becomes share an id). Two different paused timers with the same time left differ
 * unless their duration and label are also equal, and then they are the same timer to the user.
 */
export function legacyTimerId(state: ActiveTimerState): string;
/** The smallest endsAtMs of the running items; null with none running. */
export function nextDeadline(set: TimerSet): number | null;
/**
 * The timer the tab title, tab icon and badge follow: the ringing one that ended first; else the running one that ends
 * first; else the paused one with the least time left; ties take the earlier item. null for an empty set.
 */
export function leadTimer<T extends ActiveTimer>(timers: readonly T[]): T | null;
/** The ringing items, by endedAtMs ascending, ties in set order: the rows of the alert. */
export function ringingTimers<T extends ActiveTimer>(timers: readonly T[]): readonly T[];
/**
 * Display name per id: toDisplayLabel(label) ?? 'Timer'. When an earlier item has the same name (compared with
 * toLocaleLowerCase('und')), " (2)", " (3)", … is added, so names on screen are unique. For display only: never stored,
 * never in recents.
 */
export function timerNames(timers: readonly ActiveTimer[]): ReadonlyMap<string, string>;

// ---------------------------------------------------------------------------
// src/platform/types.ts  (injected browser capabilities)
// ---------------------------------------------------------------------------
export interface Clock { now(): number }

export interface Scheduler {
  setTimeout(callback: () => void, ms: number): number;
  clearTimeout(handle: number): void;
}

export interface VisibilitySource {
  isVisible(): boolean;
  /** Fires on visibilitychange (to visible), pageshow and window focus. */
  onWake(listener: () => void): () => void;
}

export interface KeyValueBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StorageEventSource {
  /**
   * Subscribes to window 'storage' events for localStorage only; delivers key + newValue. Events whose storageArea is not
   * the window's localStorage (sessionStorage) are ignored. If reading window.localStorage throws (storage blocked), the
   * subscription delivers nothing. Implemented in createBrowserServices.
   */
  onStorage(listener: (key: string | null, newValue: string | null) => void): () => void;
}

export type IdFactory = () => string; // crypto.randomUUID in production

// ---------------------------------------------------------------------------
// src/storage/appStorage.ts
// ---------------------------------------------------------------------------
export type StorageStatus = 'ok' | 'unavailable';

/**
 * Invariant in T: `encode` is a function-typed property (contravariant under strictFunctionTypes) and `decode`/`fallback`
 * are covariant. So a PersistedKey<Settings> is NOT assignable to PersistedKey<unknown>. Every AppStorage method that
 * accepts a key is therefore generic in T; never widen a parameter to PersistedKey<unknown>.
 */
export interface PersistedKey<T> {
  /**
   * 1.12.0: 'chronograph.display' added (ADR 0007). 1.13.0: 'chronograph.pins' (B4) and 'chronograph.presets' (B7)
   * added (ADR 0009). 2.0.0: 'chronograph.timers' added (B16, ADR 0012). AppStorage's KEY_NAMES (storage events it
   * delivers) lists all seven.
   */
  readonly key:
    | 'chronograph.settings'
    | 'chronograph.display'
    | 'chronograph.recents'
    | 'chronograph.pins'
    | 'chronograph.presets'
    | 'chronograph.timers'
    | 'chronograph.active';
  readonly currentVersion: number;
  /** vN -> vN+1, keyed by N. Empty for v1. */
  readonly migrations: Readonly<Record<number, (old: unknown) => unknown>>;
  /** Allow-list guard: returns a NEW object built from known fields only, or null if invalid. */
  readonly decode: (value: unknown) => T | null;
  readonly encode: (value: T) => unknown; // includes { version: currentVersion }
  readonly fallback: T;
}

/**
 * Behaviour rules (design doc 3.11 has the full table):
 * - Active store: the backend, or the in-memory map after a switch to memory mode.
 * - Memory mode: ANY backend failure (getBackend throws or returns null, probe fails, getItem/setItem/removeItem throws)
 *   switches to in-memory mode for the rest of the session: status becomes 'unavailable' and status listeners fire once.
 *   The map starts with the LAST-KNOWN value of each key: the raw string this session last read, wrote or received in a
 *   storage event (a key last seen removed or cleared is absent; a key never seen is absent). The operation that failed
 *   then completes against the map (a failed read decodes the last-known value, or returns the fallback if none).
 * - Version gate on read: a stored payload with version > currentVersion decodes to the fallback.
 * - Version gate on write (lazy): write and remove first read the value currently in the active store. If it is at most
 *   65_536 chars, JSON-parses to an object and has an integer version > currentVersion, the call is a no-op (a newer app
 *   version owns the key). Anything else (absent, older or current version, oversized, unparsable, version-less) is
 *   overwritten or removed. Nothing is cached from earlier reads. A getItem that throws during the check switches to
 *   memory mode first, then the check runs against the map.
 * - forceRemove ignores the gate. It exists only for the user's explicit "Reset saved data".
 * - Listener isolation: a listener (onExternalChange or subscribeStatus) that throws is caught and ignored; the remaining
 *   listeners still run and the adapter's state and status are unaffected.
 */
export interface AppStorage {
  readonly status: StorageStatus;
  /** Never throws. Oversize (> 65_536 chars), unparsable, invalid or newer version -> fallback. */
  read<T>(key: PersistedKey<T>): T;
  /**
   * Never throws. No-op when the lazy version gate finds a newer version. If key.encode or JSON.stringify throws, the
   * write is dropped: nothing is stored, the stored value and status are unchanged, and no switch to memory mode happens
   * (a programming error, not a storage failure). On a backend failure switches to memory mode and stores the value there.
   */
  write<T>(key: PersistedKey<T>, value: T): void;
  /** Never throws. No-op when the lazy version gate finds a newer version. On failure switches to memory mode (as write). Generic: see PersistedKey. */
  remove<T>(key: PersistedKey<T>): void;
  /**
   * Never throws. Removes the key from the active store WITHOUT the version gate, so newer-version data is deleted too.
   * Only for the explicit "Reset saved data" action (ErrorBoundary), which calls it for settingsKey, displayKey (1.12.0),
   * recentsKey, pinsKey and presetsKey (1.13.0), timersKey (2.0.0) and activeKey, then reloads. Does not notify this tab's onExternalChange listeners. On failure switches to memory mode
   * and removes the key from the map.
   */
  forceRemove<T>(key: PersistedKey<T>): void;
  /**
   * 2.0.0 (B16, ADR 0012). Never throws. The lazy version gate as a question: true when the value stored right now has a
   * version above currentVersion, so read() gives the fallback and write() and remove() do nothing.
   */
  ownedByNewer<T>(key: PersistedKey<T>): boolean;
  /**
   * Another tab changed the key; delivers the decoded value (fallback if removed, invalid or newer). A storage event with
   * a null key (another tab called clear()) delivers the fallback to every listener of every key. Events update the
   * last-known values and, in memory mode, the map too, so read() agrees with what listeners received. Listeners keep
   * firing in memory mode.
   */
  onExternalChange<T>(key: PersistedKey<T>, listener: (value: T) => void): () => void;
  subscribeStatus(listener: () => void): () => void;
}

export function createAppStorage(deps: {
  getBackend: () => KeyValueBackend | null; // may throw SecurityError; caught
  events: StorageEventSource;
}): AppStorage;

// src/storage/keys.ts
/**
 * chronograph.settings v1, unchanged in 1.12.0: decodes and encodes ONLY the five v1 fields. Its value type is
 * StoredSettings (1.12.0 name for the five fields; Settings minus DisplayPrefs). Never write display fields here
 * (ADR 0007: older app versions reject the whole object if it has an unknown property).
 */
export const settingsKey: PersistedKey<StoredSettings>;
/**
 * 1.12.0 (ADR 0007). chronograph.display v1, schema DisplayV1. decode is an exact allow-list like the others: own keys
 * exactly version, progressDirection, rotation; version === 1; progressDirection 'fill' | 'drain'; rotation null or an
 * object whose own keys are exactly intervalMinutes (5 | 15 | 60), anchorAtMs (integer 0..8_640_000_000_000_000) and
 * startBackgroundId (AssetId pattern, 1..40 chars; whether it is a known photo is repaired by SettingsStore, not here).
 * Returns a NEW object (and a new rotation object). fallback = { progressDirection: 'fill', rotation: null }.
 * encode = { version: 1, progressDirection, rotation } with rotation copied field by field (or null).
 */
export const displayKey: PersistedKey<DisplayPrefs>;
/**
 * decode (design 3.11), after the schema-level checks (at most MAX_RECENTS items, each valid, every label equal to
 * normaliseLabel(label)):
 * 1. lastUsedAtMs must be non-increasing from index 0 (ties allowed); otherwise the whole key decodes to null (fallback []).
 * 2. Walking from index 0, drop any item whose id OR recentKey(item) appeared in an earlier item, so the newest survives
 *    and a timestamp tie keeps the lower index. Decoding doesn't write the deduped list back.
 */
export const recentsKey: PersistedKey<readonly RecentTimer[]>;
/**
 * 1.13.0 (B4, ADR 0009). chronograph.pins v1, schema PinsV1. decode: own keys exactly version, items; version === 1;
 * items an array of at most MAX_PINNED; each item's own keys exactly id (UUID), label (null or a normalised Label, as
 * recents), durationSeconds (integer 1..86_400); any invalid item makes the whole key decode to null (fallback []).
 * Then, walking from index 0, drop any item whose id OR recentKey(item) appeared in an earlier item (the first
 * survives). No order rule: the stored order is the display order. Returns NEW objects; decoding doesn't write back.
 * encode = { version: 1, items } with each item copied field by field. fallback = a frozen [].
 */
export const pinsKey: PersistedKey<readonly SavedTimer[]>;
/**
 * 1.13.0 (B7, ADR 0009). chronograph.presets v1, schema PresetsV1. decode exactly as pinsKey, except items has at most
 * MAX_PRESETS and may be empty (the user removed every preset). fallback = DEFAULT_PRESETS (absent or invalid).
 */
export const presetsKey: PersistedKey<readonly SavedTimer[]>;
/**
 * 2.0.0 (B16, ADR 0012). chronograph.timers v1, schema TimersV1. decode: own keys exactly version, items; version === 1;
 * items an array of 1..MAX_TIMERS; each item's own keys exactly id (UUID, either case), timer and state, the last two
 * checked by the same helpers as activeKey (remainingMs <= segmentMs included). Any invalid item makes the whole key
 * decode to null (fallback: a frozen []). Ids are lower-cased, then an item whose id appeared in an earlier item is
 * dropped, so every id comparison in the app is case-insensitive. Returns NEW objects, with timer
 * inside state as in TimerState. Clock-free: restoreTimers applies the rules that need `now`.
 * encode = { version: 1, items } copied field by field; throws for an empty set (no timers = AppStorage.remove).
 */
export const timersKey: PersistedKey<TimerSet>;
/**
 * 2.0.0: import only (ADR 0012). The timer controller reads it, moves its timer into timersKey and removes it; nothing
 * writes it any more. Unchanged otherwise:
 * 'idle' is persisted by REMOVING the key (AppStorage.remove), never written: encode throws a TypeError for
 * { status: 'idle' }, and AppStorage.write drops encode errors, so a write(activeKey, idle) would leave the previous
 * timer stored. decode never returns idle; fallback is { status: 'idle' }.
 */
export const activeKey: PersistedKey<TimerState>;

// ---------------------------------------------------------------------------
// src/timer/timerController.ts + useTimer.ts
// ---------------------------------------------------------------------------
/**
 * One timer (2.0.0, B16: was the whole page's view). Referentially stable: the same object until this timer's state,
 * lateRing or displayed second changes, whatever the other timers do, so a memoised tile renders only for itself.
 * 1.7.0: `lateRing` replaces the 1.6.0 mount-time inference of a "restored" ring (TimesUpAlert no longer guesses; it shows
 * "Ended at HH:MM" exactly when lateRing is non-null, design 2.1).
 */
export interface TimerView {
  readonly id: string;               // 2.0.0
  readonly state: ActiveTimerState;  // 2.0.0: never idle; no timers = TimersSnapshot.timers is empty
  readonly remainingMs: number;      // updated once per displayed second while visible
  readonly progress: number;         // 0..1
  /**
   * 1.7.0. Non-null only while state.status === 'ringing' AND this tab started that ring late (LATE_RING_THRESHOLD_MS);
   * then lateRing.endedAtMs === state.endedAtMs. Null in every other state and for an on-time ring. Derived in this tab
   * when the ring starts, never persisted (chronograph.active is unchanged). Set by the controller in the same commit as
   * the ringing state, so no snapshot shows the ringing state with a stale lateRing. Rules (design 3.3):
   * - The controller's state becomes a ringing state object (prev !== next, next.status === 'ringing'), from a tick, at
   *   boot (restoreTimer result) or by adoption (onExternalChange): lateRing = lateRingAt(next, clock.now()), EXCEPT when
   *   prev is also 'ringing' with the same endedAtMs (the same ring continuing, e.g. another tab wrote the ring this tab
   *   already shows): the existing lateRing (null or not) is kept.
   * - The state leaves 'ringing' (stop, start, addMinute, adoption of a non-ringing state): lateRing = null.
   * Referentially stable: the same object until the next ring starts or the ring ends.
   */
  readonly lateRing: LateRing | null;
}

/** 2.0.0 (B16). Referentially stable until something in it changes. */
export interface TimersSnapshot {
  /** Start order, at most MAX_TIMERS. Empty = idle. The array keeps its reference while every view keeps its own. */
  readonly timers: readonly TimerView[];
  /** Timers found more than RESTORE_RING_WINDOW_MS after their end, one entry per id. Cleared by a start that adds a timer. */
  readonly missed: readonly MissedEntry[];
  /** Starts refused in this tab because MAX_TIMERS were set. Only ever grows; in memory. */
  readonly refusedStarts: number;
  /**
   * clock.now() of the last time the number of timers dropped in this tab for any reason: a stop or stopRinging here, or
   * a list adopted from another tab or a wake re-read with fewer timers. null before one and after a start here.
   */
  readonly lastDropAtMs: number | null;
  /** True while storage.ownedByNewer(timersKey): timers are kept in memory only. TopBar shows "Not saving" then. */
  readonly newerVersionOwnsTimers: boolean;
}

/** 2.0.0. One ringing timer as onRingingChange and Alarm.update receive it. */
export interface RingingTimer {
  readonly id: string;
  readonly timer: TimerSpec;
}

/** 2.0.0. 'duplicate': an accidental repeat, nothing changed; id is the timer already there. 'full': MAX_TIMERS set, nothing changed. */
export type StartResult =
  | { readonly status: 'started'; readonly id: string }
  | { readonly status: 'duplicate'; readonly id: string }
  | { readonly status: 'full' };
/** 2.0.0. See start. */
export const DUPLICATE_START_MS = 1_000;
/** 2.0.0 (ADR 0012). How long after a start a list from another tab without that timer is treated as a lost race. */
export const START_GUARD_MS = 2_000;

/**
 * 2.0.0 (B16): every method that acts on one timer takes its id. An unknown id (the timer was stopped, here or in another
 * tab) does nothing, so no action can reach a different timer.
 */
export interface TimerActions {
  /**
   * Adds a timer beside the others; never replaces one. In this order:
   * 1. 'duplicate' when the previous start attempt in this tab had the same recentKey, came less than DUPLICATE_START_MS
   *    ago, and its timer is still set. Every such attempt restarts the DUPLICATE_START_MS window, so a held Enter or a
   *    double click adds one timer, and a deliberate second press later adds a second.
   * 2. 'full' when MAX_TIMERS are set: refusedStarts + 1, nothing else.
   * 3. 'started': appended with a new id, missed cleared, lastDropAtMs null.
   * Ids are compared lower-cased throughout.
   * useTimerActions also records a started timer in recents, after it started.
   */
  start(timer: TimerSpec): StartResult;
  pause(id: string): void;
  resume(id: string): void;
  togglePause(id: string): void;     // running -> paused, paused -> running, otherwise no-op
  reset(id: string): void;           // running|paused -> paused at full duration, same place in the list
  stop(id: string): void;            // running|paused|ringing -> removed from the list
  /** "Stop all": removes the timers with these ids that are ringing, in one write. Never touches any other timer. */
  stopRinging(ids: readonly string[]): void;
  addMinute(id: string): void;       // ringing -> running for 60 s
  /**
   * 1.10.0 (B1). Dispatches { type: 'adjust', deltaMs, now: clock.now() }. Returns true when the state changed (it is then
   * persisted to chronograph.timers, re-armed and published like any change), false when the reducer ignored it.
   * Never records recents. useTimerActions().adjust announces only when it returns true: deltaMs a multiple of 60_000 ->
   * "Added N minute" / "Removed N minute" with "minutes" for N > 1 (so ±ADJUST_STEP_MS -> "Added 1 minute" /
   * "Removed 1 minute"); otherwise "Added " / "Removed " + formatDuration(|deltaMs| / 1000). The text names the requested
   * step, also when the reducer clamped it.
   */
  adjust(id: string, deltaMs: number): boolean;
  /**
   * 1.11.0 (B22). Dispatches { type: 'clearLabel' }. Returns true when the state changed (then persisted to
   * chronograph.timers, re-armed and published like any change), false when the reducer ignored it (canClearLabel false).
   * Never records, edits or removes recents. useTimerActions().clearLabel announces "Label cleared" only when it returns
   * true.
   */
  clearLabel(id: string): boolean;
  dismissMissed(id: string): void;
}

export interface TimerController extends TimerActions {
  getSnapshot(): TimersSnapshot;
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

/**
 * Never arms a deadline later than segmentMs + CLOCK_SKEW_TOLERANCE_MS from now (1.5.0): boot and adoption go through
 * restoreTimer, every tick (display, deadline, wake) through timerReducer, and both rebase. A rebased state at boot or
 * from a tick is persisted (it differs from what was stored); one adopted from another tab is not written back.
 * Sets TimerView.lateRing as specified there (1.7.0), per timer. lateRing never affects arming, persistence or
 * onRingingChange.
 * 2.0.0 (B16, design 3.17.3, ADR 0012):
 * - One deadline timeout, at nextDeadline(set), and one display timeout, at the nearest whole-second boundary of any
 *   running timer, for the whole set.
 * - Every change re-reads timersKey, applies one action by id and writes, all synchronously. While
 *   storage.ownedByNewer(timersKey) the set in memory is kept, the stored value and its events are ignored, nothing is
 *   imported, and newerVersionOwnsTimers is true.
 * - A timersKey external change is only a signal: the controller ignores the delivered value and re-reads the key, so a
 *   late event can't roll back a newer write. Every read (a change, an event, a wake) goes through the same steps:
 *   restoreTimers(stored, now, held ids), mergeTimers with the held set, then the start guard.
 * - Start guard: the controller keeps every id it started in the last START_GUARD_MS ("recent starts"). A stop,
 *   stopRinging or a capacity-1 replace in this tab removes that id from the recent starts. On every read, in this order,
 *   for each recent start missing from the stored list: (1) if this tab no longer holds it in memory, drop it from the
 *   recent starts and do nothing; (2) if there is room (MAX_TIMERS, or `capacity`), add it back with the state this tab
 *   holds for it now (paused stays paused) and write the result; (3) otherwise refusedStarts + 1 and drop it from the
 *   recent starts, so each id is refused at most once. Never the state it had at start.
 * - Imports activeKey at boot, on its external change and on wake, only when ownedByNewer(timersKey) is false: if
 *   legacyTimerId(state) is not held and there is room, restore it, add it, write timersKey first, then remove activeKey.
 *   If that id is held, remove activeKey only when the held item has the same TimerSpec; otherwise leave it. Never
 *   writes activeKey.
 * - onRingingChange runs synchronously inside the change, before listeners are notified, whenever the list of ringing
 *   timers changes (ids or specs), with that list in ringingTimers order; [] when the last one stops. It also runs at
 *   boot when a restored timer rings. A throw from it is swallowed.
 * - `capacity` exists only between tasks B16d and B16j: 1 keeps the replace-on-start behaviour of 1.21.0 (no 'duplicate';
 *   'full' only when two or more timers are already held). Held timers beyond it (written by a later build, planted, or
 *   imported) are kept, shown and rung; the start guard never re-adds beyond it. B16j deletes it; from then on the
 *   capacity is MAX_TIMERS.
 */
export function createTimerController(deps: {
  clock: Clock;
  scheduler: Scheduler;
  visibility: VisibilitySource;
  storage: AppStorage;               // reads/writes timersKey, imports activeKey, follows onExternalChange of both
  newId: IdFactory;                  // UUID-shaped: the guard rejects anything else
  onRingingChange: (ringing: readonly RingingTimer[]) => void;
  capacity?: 1 | 4;                  // temporary, see above
}): TimerController;

/** 2.0.0: replaces useTimer. Re-renders when the snapshot changes. */
export function useTimers(): TimersSnapshot;
/**
 * 2.0.0. Announcements: exactly as in 1.21.0 while one timer is set when the action runs. With several, the timer is
 * named (timerNames): "tea paused", "tea resumed", "tea reset", "tea stopped", "Added 1 minute to tea", "Removed 1 minute
 * from tea", "tea: label cleared" (the name before clearing). A start beside others adds the count: "rice, 15 min, started.
 * 2 timers." stopRinging, 'duplicate' and 'full' announce nothing here (the alert and the toast speak).
 * start() starts the timer first and records it in recents only when the result is 'started'.
 */
export function useTimerActions(): TimerActions;

// src/timer/focusTimer.ts (2.0.0, B16, design 3.17.6)
/**
 * Moves focus to the section of the timer with this id. Without an id, or when it isn't on the page: the one timer's
 * section, or the idle section, or with several timers #timers-heading. Call it after the DOM has the change (flushSync).
 * Finds the section by walking `[data-timer-id]` elements and comparing `dataset.timerId`; it never builds a selector
 * from an id.
 */
export function focusTimer(id?: string): void;

// ---------------------------------------------------------------------------
// src/domain/recents.ts (pure) + src/recents/recentsStore.ts + useRecents.ts
// ---------------------------------------------------------------------------
export const MAX_RECENTS = 10;

export interface RecentTimer {
  readonly id: string;               // uuid
  readonly label: string | null;
  readonly durationSeconds: number;
  readonly lastUsedAtMs: number;
}

/** (label?.toLocaleLowerCase('und') ?? '') + '|' + durationSeconds */
export function recentKey(spec: TimerSpec): string;
/** Merge on recentKey (keep id, take new label casing and time), move to front, cap at MAX_RECENTS. */
export function addRecent(list: readonly RecentTimer[], spec: TimerSpec, now: number, newId: IdFactory): readonly RecentTimer[];
export function removeRecent(list: readonly RecentTimer[], id: string): readonly RecentTimer[];

// --- 1.13.0 (B4, ADR 0009, design 3.4): pinned timers ---------------------------------------------------------------
/** Pinned timers count toward the MAX_RECENTS cards shown; at most this many can be pinned. */
export const MAX_PINNED = 10; // === MAX_RECENTS
/** A pinned timer as stored in chronograph.pins (SavedTimerV1). */
export interface SavedTimer {
  readonly id: string;               // uuid; the id it had as a recent, kept on unpin
  readonly label: string | null;
  readonly durationSeconds: number;
}
/** One card on screen. */
export interface RecentCard extends SavedTimer {
  readonly pinned: boolean;
}
/** Both stored lists. recents holds unpinned timers only (newest first, up to MAX_RECENTS, even when fewer show). */
export interface RecentsLists {
  readonly pinned: readonly SavedTimer[];
  readonly recents: readonly RecentTimer[];
}
/**
 * Pure. All pinned (stored order, pinned: true), then the recents whose id and recentKey match no pinned timer, in
 * stored order, cut to MAX_RECENTS - pinned.length (pinned: false). So at most MAX_RECENTS cards, and Alt+N is
 * cards[N-1].
 */
export function visibleCards(lists: RecentsLists): readonly RecentCard[];
/**
 * Pure; every function below returns the SAME lists object (===) when nothing changes, and otherwise a new object
 * whose unchanged list keeps its reference, so the store can write only the keys that changed.
 * recordStart: if recentKey(spec) matches a pinned timer, pinned is unchanged (no reorder, its label casing kept) and
 * recents loses any entry with that key (=== if none). Otherwise recents = addRecent(recents without entries matching
 * any pinned timer, spec, now, newId).
 */
export function recordStart(lists: RecentsLists, spec: TimerSpec, now: number, newId: IdFactory): RecentsLists;
/**
 * id must be a recent that is not hidden by a pinned match, and pinned.length < MAX_PINNED; otherwise no-op.
 * pinned gains { id, label, durationSeconds } at the END; recents loses that id and any entry with its recentKey.
 */
export function pinTimer(lists: RecentsLists, id: string): RecentsLists;
/**
 * id must be pinned; otherwise no-op. pinned loses it; recents gets it at the FRONT with the same id and
 * lastUsedAtMs = now, after dropping any entry with its id or recentKey, capped at MAX_RECENTS (the oldest drops).
 */
export function unpinTimer(lists: RecentsLists, id: string, now: number): RecentsLists;
/**
 * Pinned id: pinned loses it and recents loses every entry with its recentKey, so it doesn't come back as a recent.
 * Recent id: recents = removeRecent(recents, id). Unknown id: no-op.
 */
export function deleteTimer(lists: RecentsLists, id: string): RecentsLists;

// --- 1.16.0 (B10, design 3.4b): rename a card -----------------------------------------------------------------------
/**
 * Pure. Gives card `id` the name `label` (null = no name). id, durationSeconds, lastUsedAtMs and the card's place are
 * kept: a rename is not a use. Returns the SAME lists object (===) when: id is unknown; id is a recent hidden by a pinned
 * timer (same id or recentKey); label is not null and not a storable Label (normaliseLabel(label) !== label, or more
 * than MAX_LABEL_LENGTH code points); or label === the current label. Otherwise a new object whose unchanged list keeps
 * its reference. With K = recentKey({ label, durationSeconds }):
 * - Pinned id: its label changes in place. Then, walking pinned from index 0, any item whose id or recentKey appeared
 *   in an earlier item is dropped (an earlier pin with K absorbs the renamed one; a later pin with K is absorbed by it).
 *   recents loses every entry with the pin's id, its OLD recentKey (older-tab duplicates of the pin, which would
 *   otherwise stop matching it and appear) or K (the card it merges with).
 * - Recent id, K equal to a pinned timer's recentKey: recents loses the id (merged into that pin); pinned is unchanged,
 *   the pin keeps its own label casing.
 * - Recent id otherwise: its label changes in place. Then, walking recents from index 0, any item whose id or recentKey
 *   appeared in an earlier item is dropped, so of two cards with K the newer survives (as the recentsKey guard keeps
 *   the newest).
 * Every changed list passes recentsKey / pinsKey decode unchanged: order (lastUsedAtMs untouched), no duplicate id or
 * recentKey, normalised labels.
 */
export function renameTimer(lists: RecentsLists, id: string, label: string | null): RecentsLists;

// --- 1.17.0 (B12, design 3.4c): clear recent timers -----------------------------------------------------------------
/**
 * Pure. Returns the SAME lists object (===) when recents is empty; otherwise { pinned: lists.pinned (same reference),
 * recents: [] }. Pinned timers are never cleared (Q44). Removes the recents hidden by the cut or by a pinned match too.
 */
export function clearRecents(lists: RecentsLists): RecentsLists;

/**
 * Reads and follows recentsKey AND pinsKey (1.13.0). Write order when both keys change: the key that GAINS the timer
 * first (pin: pins then recents; unpin: recents then pins; delete of a pinned timer: recents then pins), so another tab
 * never sees the timer missing, only a duplicate that visibleCards hides. Changes from another tab are adopted without
 * writing back. getSnapshot returns visibleCards(lists), referentially stable until either list changes.
 */
export interface RecentsStore {
  /** 1.13.0: RecentCard (was RecentTimer; no app code read lastUsedAtMs). */
  getSnapshot(): readonly RecentCard[];
  subscribe(listener: () => void): () => void;
  /** recordStart with clock.now(); writes chronograph.recents only if it changed. */
  add(spec: TimerSpec): void;
  /** deleteTimer. */
  remove(id: string): void;
  /** 1.13.0. pinTimer; true when it changed something. */
  pin(id: string): boolean;
  /** 1.13.0. unpinTimer with clock.now(); true when it changed something. */
  unpin(id: string): boolean;
  /**
   * 1.16.0 (B10). renameTimer (no clock: a rename is not a use). Writes chronograph.recents first, then
   * chronograph.pins, each only if it changed: everything recents loses is merged into the renamed or surviving card,
   * so another tab between the two storage events never shows a card that should be hidden. True when something
   * changed.
   */
  rename(id: string, label: string | null): boolean;
  /**
   * 1.17.0 (B12). clearRecents; when it changed something, storage.remove(recentsKey) (never a write, and pins are never
   * written), then adopt and notify. remove keeps the lazy version gate. True when something changed.
   */
  clear(): boolean;
  /**
   * 1.17.0 (B12). True when the recents list this store holds is not empty, shown or hidden (cut by pins, or matching a
   * pin). A boolean, so usable directly as a useSyncExternalStore snapshot.
   */
  canClear(): boolean;
}
/**
 * 1.17.0 (B12, Q47): optional `visibility`. On visibility.onWake the store reads recentsKey and pinsKey (the normal read
 * pipeline) and adopts each list that differs from the one it holds, compared item by item (id, label,
 * durationSeconds, and lastUsedAtMs for recents). An equal list keeps its reference; when both are equal nothing is
 * notified and getSnapshot keeps its reference. Never writes. Without `visibility` there is no re-read (as before).
 */
export function createRecentsStore(deps: {
  storage: AppStorage;
  clock: Clock;
  newId: IdFactory;
  visibility?: VisibilitySource;
}): RecentsStore;

export function useRecents(): {
  /** 1.13.0: visible cards, pinned first. */
  readonly items: readonly RecentCard[];
  remove(id: string): void;
  /** Starts items[index] (0-based) through useTimerActions().start, beside any running timer (2.0.0). null if out of range. */
  restart(index: number): StartResult | null;
  /**
   * 1.13.0. Pins or unpins items with this id (by its current pinned flag). Announces "Pinned <name>" / "Unpinned
   * <name>" only when the store returns true, <name> being the card's name as in its Delete button ("tea, 4 min",
   * "4 min"). No-op for an unknown id.
   */
  togglePin(id: string): void;
  /**
   * 1.16.0 (B10, design 3.4b). Renames the card with this id through RecentsStore.rename. Before the call, `other` is the
   * first card in items with a different id and recentKey({ label, durationSeconds: that card's durationSeconds }).
   * Store true and `other` found: 'merged', announces "Merged with <other's name>". Store true otherwise: 'renamed',
   * announces "Renamed to <new name>". id not in items, or store false: 'unchanged', nothing announced. <name> as in the
   * Delete button ("tea, 4 min"; "4 min" with no label).
   */
  rename(id: string, label: string | null): RenameResult;
  /** 1.17.0 (B12). RecentsStore.canClear, re-rendering when it changes. */
  readonly canClear: boolean;
  /**
   * 1.17.0 (B12, design 3.4c). RecentsStore.clear. Announces exactly "Recent timers cleared" when it returns true;
   * nothing otherwise. Never touches the timer.
   */
  clear(): boolean;
};
/** 1.16.0 (B10). */
export type RenameResult = 'renamed' | 'merged' | 'unchanged';

// ---------------------------------------------------------------------------
// src/domain/presets.ts (pure) + src/presets/presetsStore.ts + usePresets.ts  (1.13.0, B7, design 3.4a)
// ---------------------------------------------------------------------------
export const MAX_PRESETS = 8;
/**
 * The built-in chips, shown while chronograph.presets is absent or invalid: label null and 1, 3, 5, 10, 25 min, with
 * the fixed ids '00000000-0000-4000-8000-00000000000' + 1..5 (valid UUIDs, so they survive the guard when written).
 */
export const DEFAULT_PRESETS: readonly SavedTimer[];
export type PresetError = 'full' | 'duplicate';
/**
 * Pure. Each returns a NEW list, or the error. 'duplicate': another preset (not `id` itself, for edit) has the same
 * recentKey. 'full': the list already has MAX_PRESETS. A new preset is appended last with newId(); an edit keeps the
 * id and position.
 */
export function addPreset(list: readonly SavedTimer[], spec: TimerSpec, newId: IdFactory): readonly SavedTimer[] | PresetError;
export function editPreset(list: readonly SavedTimer[], id: string, spec: TimerSpec): readonly SavedTimer[] | PresetError;
/** Same list (===) when the id is not present. */
export function removePreset(list: readonly SavedTimer[], id: string): readonly SavedTimer[];
/**
 * Text to prefill the edit field: label + ' ' + formatDuration(seconds), or formatDuration(seconds) for no label.
 * Intended to re-parse to the same preset (parseDuration(presetText(p)) ok with p's label and seconds); the B7a test
 * proves it for a fixed sample list. It is only a prefill: the user can change it, and Save parses it again.
 */
export function presetText(spec: TimerSpec): string;

export interface PresetsSnapshot {
  readonly items: readonly SavedTimer[];
  /** True while chronograph.presets is absent or invalid (items === DEFAULT_PRESETS). */
  readonly isDefault: boolean;
}
/** Reads and follows presetsKey; changes from another tab are adopted without writing back. */
export interface PresetsStore {
  getSnapshot(): PresetsSnapshot;    // referentially stable until a change
  subscribe(listener: () => void): () => void;
  /** Writes presetsKey on success; returns the error otherwise (nothing written). */
  add(spec: TimerSpec): PresetError | null;
  edit(id: string, spec: TimerSpec): PresetError | null;
  remove(id: string): void;
  /** storage.remove(presetsKey) (gated); items become DEFAULT_PRESETS. No-op while isDefault. */
  restoreDefaults(): void;
}
export function createPresetsStore(deps: { storage: AppStorage; newId: IdFactory }): PresetsStore;
export function usePresets(): PresetsSnapshot & Pick<PresetsStore, 'add' | 'edit' | 'remove' | 'restoreDefaults'>;

// ---------------------------------------------------------------------------
// src/settings/settingsStore.ts + useSettings.ts
// ---------------------------------------------------------------------------
export type ThemeSetting = 'light' | 'dark' | 'system';

/** The five fields stored in chronograph.settings v1 (1.12.0: named; the shape is unchanged). */
export interface StoredSettings {
  readonly soundId: string;          // manifest sound id
  readonly volume: number;           // 0..100
  readonly backgroundId: string;     // manifest background id or 'plain'; while rotation !== null: the last fixed choice
  readonly theme: ThemeSetting;
  readonly notificationsEnabled: boolean;
}

/** 1.12.0 (B20). 'fill': the bar shows elapsed time (default). 'drain': it shows remaining time. Design 2.1. */
export type ProgressDirection = 'fill' | 'drain';
/** 1.12.0 (B18). Minutes each photo shows (open question Q23). */
export type RotationIntervalMinutes = 5 | 15 | 60;
/** 1.12.0 (B18, ADR 0008). Rotation is derived from these three values and the clock; nothing is stored as it runs. */
export interface BackgroundRotation {
  readonly intervalMinutes: RotationIntervalMinutes;
  readonly anchorAtMs: number;       // integer epoch ms: when rotation was turned on or its interval last changed
  readonly startBackgroundId: string; // a manifest photo id (SettingsStore repairs unknown ids to the first photo)
}
/** 1.12.0 (ADR 0007). The fields stored in chronograph.display v1. */
export interface DisplayPrefs {
  readonly progressDirection: ProgressDirection;
  readonly rotation: BackgroundRotation | null; // null: show backgroundId
}

/** 1.12.0: StoredSettings plus DisplayPrefs. Still the one settings object the UI reads. */
export interface Settings extends StoredSettings, DisplayPrefs {}

/**
 * soundId/backgroundId from manifest.defaults, volume 70, theme 'system', notificationsEnabled false;
 * 1.12.0: progressDirection 'fill', rotation null.
 */
export const DEFAULT_SETTINGS: Settings;

export interface SettingsStore {
  getSnapshot(): Settings;
  subscribe(listener: () => void): () => void;
  /**
   * Clamps volume, replaces unknown ids with defaults, then persists.
   * 1.12.0 (ADR 0007, design 3.5):
   * - progressDirection: applied only if 'fill' or 'drain'; any other value is ignored (current kept).
   * - rotation: undefined (absent) = not named. null = stop rotating. An object is applied only if intervalMinutes is
   *   5, 15 or 60 and anchorAtMs an integer in 0..8_640_000_000_000_000; otherwise ignored (current kept). Its
   *   startBackgroundId is repaired: not a manifest photo -> the first manifest photo; manifest without photos ->
   *   rotation null. The stored and published rotation is a NEW object built from those three fields.
   * - Writes chronograph.settings when the patch names any StoredSettings field (as before 1.12.0), and
   *   chronograph.display when it names progressDirection or rotation, settings FIRST, so another tab never sees
   *   rotation stop before the new backgroundId arrives. Listeners fire once per update call, and not at all when the
   *   repaired result equals the snapshot (snapshot reference kept).
   * Reading (boot and onExternalChange of EITHER key) applies the same repair, so the snapshot always satisfies the
   * rules above. A storage event for one key never resets the other key's fields.
   */
  update(patch: Partial<Settings>): void;
}
/** 1.12.0: reads and follows settingsKey AND displayKey (deps unchanged). */
export function createSettingsStore(deps: { storage: AppStorage; manifest: AssetManifest }): SettingsStore;

export function useSettings(): { readonly settings: Settings; update(patch: Partial<Settings>): void };

// ---------------------------------------------------------------------------
// src/settings/backgroundRotation.ts  (pure; 1.12.0, B18, ADR 0008, design 3.5)
// ---------------------------------------------------------------------------
/** Offered in Settings in this order; labels "5 min", "15 min", "1 hour". */
export const ROTATION_INTERVALS_MINUTES: readonly [5, 15, 60];
/** Used when the user picks "Rotate" and no interval was chosen before (open question Q23). */
export const DEFAULT_ROTATION_INTERVAL_MINUTES: 15;

/** Ids of m.backgrounds in manifest order. Plain is not a manifest background, so it is never included. */
export function rotationPhotoIds(m: AssetManifest): readonly string[];

/**
 * The background id to display. Pure, never throws.
 * - rotation null, or photoIds empty: settings.backgroundId.
 * - Otherwise photoIds[mod(start + k, n)] where n = photoIds.length, start = photoIds.indexOf(startBackgroundId)
 *   (0 if absent), k = Math.floor((now - anchorAtMs) / (intervalMinutes * 60_000)), mod(a, n) = ((a % n) + n) % n.
 *   So now < anchorAtMs (clock set back, edited value) still gives a valid photo, and k never needs a stored counter.
 */
export function shownBackgroundId(
  settings: Pick<Settings, 'backgroundId' | 'rotation'>,
  photoIds: readonly string[],
  now: number,
): string;

/**
 * Milliseconds from now to the next photo change: I - mod(now - anchorAtMs, I), I = intervalMinutes * 60_000.
 * Always an integer in 1..I for integer inputs (exactly at a boundary it returns I). Pure, never throws.
 */
export function msUntilNextRotation(rotation: BackgroundRotation, now: number): number;

/**
 * The rotation to store when the user picks "Rotate" or changes the interval: { intervalMinutes, anchorAtMs: now,
 * startBackgroundId: shownId if it is in photoIds, else photoIds[0] }. So the photo on screen doesn't change at that
 * moment (from Plain the first photo appears). Returns null when photoIds is empty. Pure.
 */
export function startRotation(
  shownId: string,
  photoIds: readonly string[],
  intervalMinutes: RotationIntervalMinutes,
  now: number,
): BackgroundRotation | null;

// ---------------------------------------------------------------------------
// src/assets/assets.ts
// ---------------------------------------------------------------------------
export interface SoundAsset {
  readonly id: string;
  readonly title: string;
  readonly loopGapMs: number;
  /**
   * Since 1.4.0 every shipped sound is 'synth' (7 recipes, design 3.6). The 'file' variant stays in the type because the
   * manifest format still accepts it (assets.schema.json FileSound, dormant) and the audio service's file path and
   * startLoop fallback are kept and tested. UI code must not assume either variant is absent.
   */
  readonly source: { readonly kind: 'file'; readonly url: string } | { readonly kind: 'synth'; readonly recipe: string };
}
export interface BackgroundAsset {
  readonly id: string;
  readonly title: string;
  readonly url: string;              // hashed Vite URL
  readonly thumbUrl: string;
  readonly tone: 'light' | 'dark';
  readonly objectPosition: string;   // default 'center'
}
export interface Credit { readonly title: string; readonly author: string; readonly sourceUrl: string | null; readonly licence: string }
export interface AssetManifest {
  readonly defaults: { readonly soundId: string; readonly backgroundId: string };
  readonly sounds: readonly SoundAsset[];
  readonly backgrounds: readonly BackgroundAsset[];
  readonly credits: readonly Credit[];
}
/** Built from src/assets/manifest.json + import.meta.glob URL maps. */
export const manifest: AssetManifest;
export function findSound(m: AssetManifest, id: string): SoundAsset | undefined;
export function findBackground(m: AssetManifest, id: string): BackgroundAsset | undefined; // 'plain' -> undefined

// ---------------------------------------------------------------------------
// src/audio/audioService.ts + synth.ts
// ---------------------------------------------------------------------------
/** The subset of Web Audio the service uses, so tests can pass fakes. */
export interface AudioContextLike {
  readonly state: 'suspended' | 'running' | 'closed' | 'interrupted';
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: AudioNode;
  resume(): Promise<void>;
  createGain(): GainNode;
  createBufferSource(): AudioBufferSourceNode;
  createBuffer(channels: number, length: number, sampleRate: number): AudioBuffer;
  decodeAudioData(data: ArrayBuffer): Promise<AudioBuffer>;
}

/**
 * Starts 'locked'. Transitions are one-way (1.8.0, documents existing behaviour): 'locked' -> 'ready' or
 * 'locked' -> 'unsupported'; both are terminal. Listeners fire only on a change.
 */
export type AudioStatus = 'locked' | 'ready' | 'unsupported';

export interface AudioService {
  getStatus(): AudioStatus;
  subscribe(listener: () => void): () => void;
  /**
   * Call from a user gesture. Creates/resumes the context, plays a silent buffer, starts any pending loop.
   * Safe to call on every gesture (1.8.0): repeated and overlapping calls are allowed and harmless. A call without user
   * activation leaves the status 'locked' (resume() may reject, resolve with the context still suspended, or stay
   * pending until a later call that has activation lets the context start). Once 'ready' or 'unsupported', a call
   * changes nothing. Callers keep calling until getStatus() is no longer 'locked' (design 3.6) and must not
   * de-duplicate in-flight calls.
   */
  unlock(): Promise<void>;
  /**
   * Plays once (no gap/loop), cancelling any earlier preview. Never interrupts a ringing loop.
   * No fallback: if the sound is unknown or its file fails to fetch or decode, plays nothing and resolves.
   */
  preview(soundId: string, volume: number): Promise<void>;
  /**
   * Loops sound + loopGapMs until stop(). If locked, remembered and started on unlock().
   * Fallback (design 3.6): if soundId is unknown or its file fails to fetch (fetchSound rejects) or decode
   * (decodeAudioData rejects), loops manifest.defaults.soundId (always a synth sound) at the same volume with that
   * sound's loopGapMs instead. The fallback starts only if this request is still current (no stop() or later startLoop
   * since). Failed loads are not cached; the next call retries the file. If the default also fails to render, nothing
   * plays. Never rejects.
   */
  startLoop(soundId: string, volume: number): Promise<void>;
  setVolume(volume: number): void;   // 0..100, applies to the playing loop/preview
  stop(): void;                      // stops loop, preview and any pending loop
  /**
   * 1.14.0 (B25, ADR 0010). Whether a timer is set (running, paused or ringing). The composition root calls it with
   * timer status !== 'idle' at creation and on every timer change; repeated calls with the same value do nothing.
   * Only the 'while-armed' policy acts on it (see AudioSessionPolicy). Never throws, never starts an audible sound.
   */
  setArmed(armed: boolean): void;
}

/**
 * 1.14.0 (B25, ADR 0010, design 3.13). The page's audio session. The browser port sets navigator.audioSession.type:
 * claim() -> 'playback' (exclusive; the iOS Ring/Silent switch does not mute it), release() -> 'auto' (WebKit gives a
 * Web Audio-only page the mixable 'ambient' category). Both are no-ops when navigator.audioSession is missing or
 * already has that type, and never throw (a throwing setter is caught).
 */
export interface AudioSessionPort {
  claim(): void;
  release(): void;
}

/**
 * 1.14.0 (ADR 0010). When the service holds the claim ("wanted"):
 * - always: from startLoop() (also while locked, as a pending loop) until stop(); and from preview() (synchronously,
 *   before unlock() runs) until that preview's sound ends, it plays nothing, a newer preview replaces it, or stop().
 * - 'on-sound' (target): only the two cases above. setArmed() is recorded but changes nothing.
 * - 'while-armed' (fallback): also while setArmed(true). On the change to armed, with a context that exists and is
 *   not closed, it plays the same silent one-frame buffer and calls resume() as unlock() does (meant to run inside
 *   the Start gesture, so the context is activated under 'playback').
 * Rules for both: claim() runs exactly when "wanted" goes false -> true and release() exactly when it goes true ->
 * false, so they alternate, starting with claim(); nothing is called at creation (the page starts as 'auto').
 * claim() runs before any createContext(), resume() or start() of the source it is for, so a context created or
 * resumed by unlock() while a sound is wanted is created or resumed under 'playback'. unlock() itself never calls the
 * port (PR #36's call on every gesture is gone). When the status becomes 'unsupported', a held claim is released once
 * and the port is never called again.
 */
export type AudioSessionPolicy = 'on-sound' | 'while-armed';

export interface SynthRecipe {
  readonly durationMs: number;
  /** Renders into an OfflineAudioContext-like target. */
  render(ctx: OfflineAudioContextLike): void;
}
export interface OfflineAudioContextLike {
  readonly sampleRate: number;
  readonly destination: AudioNode;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
  startRendering(): Promise<AudioBuffer>;
}
/**
 * Keys (1.4.0): 'chime', 'soft-bell', 'beeper', 'pulse', 'arpeggio', 'wood-block', 'marimba' (design 3.6 describes each).
 * Every synth manifest entry's recipe is a key here (audio test); every recipe's notes end within its durationMs.
 * Bounds (1.5.0, tested in src/audio/synth.test.ts): every oscillator frequency is in (0, 20_000] Hz, every tone's peak
 * gain in (0, 1], and the summed gain envelope of all tones stays <= 1 at every 1 ms step of durationMs.
 */
export const synthRecipes: Readonly<Record<string, SynthRecipe>>;

export function createAudioService(deps: {
  createContext: () => AudioContextLike | null;                       // null -> 'unsupported'
  createOfflineContext: (lengthFrames: number, sampleRate: number) => OfflineAudioContextLike;
  fetchSound: (url: string) => Promise<ArrayBuffer>;                   // same-origin, served from SW precache; unused while the manifest is synth only
  manifest: AssetManifest;
  recipes: Readonly<Record<string, SynthRecipe>>;
  session?: AudioSessionPort;        // 1.14.0; replaces PR #36's uncontracted prepareSession. Absent: no session calls
  sessionPolicy?: AudioSessionPolicy; // 1.14.0; default 'on-sound'. The browser root passes AUDIO_SESSION_POLICY
}): AudioService;

// src/app/createBrowserServices.ts (1.14.0, ADR 0010)
/**
 * The policy the app ships. 'on-sound' only after the iPhone checklist (design 3.13, B25c) passes; else 'while-armed'.
 * createBrowserServices passes it with createAudioPorts(win).session, then calls
 * audio.setArmed(timer.getSnapshot().state.status !== 'idle') once after creating the timer controller and again from
 * a timer.subscribe listener (synchronously, so a Start click's activation is still live). dispose() unsubscribes.
 */
export const AUDIO_SESSION_POLICY: AudioSessionPolicy;

// ---------------------------------------------------------------------------
// src/alerts/notifier.ts, titleFlasher.ts, alarm.ts
// ---------------------------------------------------------------------------
export type NotifyPermission = 'default' | 'granted' | 'denied' | 'unsupported';

export interface Notifier {
  permission(): NotifyPermission;
  /** Must be called from a user gesture (settings toggle). */
  request(): Promise<NotifyPermission>;
  /**
   * No-op unless permission is 'granted'. Uses new Notification(); falls back to registration.showNotification().
   * title and body each pass through toDisplayLabel first (stripped, at most MAX_LABEL_LENGTH code points); null -> ''.
   */
  show(title: string, body: string): void;
  close(): void;
}
export function createNotifier(deps: {
  NotificationCtor: typeof Notification | undefined;
  getRegistration: () => Promise<ServiceWorkerRegistration | undefined>;
  focusWindow: () => void;
}): Notifier;

export interface TitleFlasher {
  /**
   * Shows the alert title at once, then alternates it with the current base title every 1000 ms.
   * Alert title: `Time's up: <toDisplayLabel(label)>`, or `Time's up` when toDisplayLabel(label) is null.
   * Base defaults to `Chronograph`.
   */
  start(label: string | null): void;
  stop(): void; // cancels flashing and restores the current base title
  /**
   * Sets the base. Applied to document.title at once unless the alert title is showing; then it shows at the next flip.
   * Not altered here: callers that put a label in it build it with toDisplayLabel (CountdownBlock title effect, F14).
   */
  setBase(title: string): void;
}
export function createTitleFlasher(deps: { doc: Pick<Document, 'title'>; scheduler: Scheduler }): TitleFlasher;

/**
 * Glue called by the timer controller's onRingingChange (2.0.0, B16; was ring/silence). One alarm for every ringing timer:
 * - [] -> non-empty: audio.startLoop(settings), titleFlasher.start, notifier.show if hidden && enabled.
 * - non-empty -> non-empty: the loop is never touched, so the sound doesn't restart. titleFlasher.start with the new text.
 *   Notification: when any id is new (even if another left at the same time), notifier.show if hidden && enabled; when
 *   no id is new but some left, and a notification shown in this ringing period may still be open, notifier.show with
 *   the remaining names if hidden && enabled, else notifier.close. Same tag, so each show replaces the one on screen
 *   (no `renotify`, which is not Baseline). A notification never names a timer that has stopped.
 * - non-empty -> []: audio.stop, titleFlasher.stop, notifier.close. [] -> []: nothing.
 * Text for one timer: as 1.21.0. For n >= 2: title label `${n} timers`, notification body the labels (or durations)
 * joined with ", ", which notifier.show cuts to MAX_LABEL_LENGTH. Each channel fails on its own (T14).
 */
export interface Alarm {
  update(ringing: readonly RingingTimer[]): void;
}
export function createAlarm(deps: {
  audio: AudioService;
  notifier: Notifier;
  titleFlasher: TitleFlasher;
  visibility: VisibilitySource;
  getSettings: () => Settings;
}): Alarm;

// ---------------------------------------------------------------------------
// src/platform/device.ts (pure; 1.14.0, B24, design 3.13)
// ---------------------------------------------------------------------------
/** Read once at startup from navigator, in memory only: never stored, logged or sent (T11). Hints only, never claims. */
export interface DeviceTraits {
  /** iPhone, iPad or iPod: userAgent has iPhone|iPad|iPod, or platform 'MacIntel' with maxTouchPoints > 1 (iPadOS). */
  readonly appleTouch: boolean;
  /** appleTouch, or userAgentData.mobile === true, or userAgent has 'Android'. */
  readonly mobile: boolean;
  /** navigator.audioSession !== undefined (Safari 16.4+). */
  readonly audioSession: boolean;
  /**
   * 1.15.0 (B8, design 2.3). The browser or desktop uses Alt+1-9 for itself (Chrome and Firefox tab keys on Linux and
   * BSD, Chrome's on Android, ChromeOS shelf apps): userAgent matches /\b(?:X11|Linux|CrOS)\b/ (case-sensitive). When
   * true, plain Alt+digit is not a shortcut (ShortcutContext.altDigits is false); Alt+Shift+digit always is.
   */
  readonly altDigitsTaken: boolean;
}
export function detectDevice(nav: {
  readonly userAgent: string;
  readonly platform: string;
  readonly maxTouchPoints: number;
  readonly userAgentData?: { readonly mobile: boolean };
  readonly audioSession?: unknown;
}): DeviceTraits;

// ---------------------------------------------------------------------------
// src/audio/soundCheck.ts (pure; 1.14.0, B24, design 3.13)
// ---------------------------------------------------------------------------
export type SoundCheckId =
  | 'unsupported'            // problem: audio status 'unsupported'
  | 'locked'                 // problem: audio status 'locked'
  | 'volume-zero'            // problem: volume === 0 and status not 'unsupported'
  | 'ios-silent-switch'      // problem: appleTouch, no audioSession, status not 'unsupported'
  | 'mobile-background'      // caution: mobile
  | 'notifications-blocked'  // caution: notificationsEnabled and permission 'denied'
  | 'apple-volume-hint';     // hint: appleTouch, audioSession, status not 'unsupported'
export type SoundCheckKind = 'problem' | 'caution' | 'hint';
export interface SoundCheckItem {
  readonly id: SoundCheckId;
  readonly kind: SoundCheckKind;
  readonly text: string;     // the exact sentence in design 3.13; the same text is shown and announced
}
export interface SoundCheckInput {
  readonly audioStatus: AudioStatus;
  readonly volume: number;
  readonly notificationsEnabled: boolean;
  readonly notifyPermission: NotifyPermission;
  readonly device: DeviceTraits;
}
/** Every item whose condition holds, in SoundCheckId declaration order (problems, then cautions, then the hint). */
export function soundCheck(input: SoundCheckInput): readonly SoundCheckItem[];
/** Delay after a timer starts before the notice is evaluated, so the Start gesture's unlock() can settle (design 3.13). */
export const SOUND_CHECK_DELAY_MS = 1000;

// ---------------------------------------------------------------------------
// src/platform/fullscreen.ts (1.18.0, B9, design 3.14)
// ---------------------------------------------------------------------------
/**
 * The unprefixed Fullscreen API of one document, injected so the focus view store is testable. Never throws, never
 * rejects. No prefixed (webkit) calls: a browser with only those gets the CSS-only focus view.
 */
export interface FullscreenPort {
  /** doc.fullscreenEnabled === true. False or missing on iPhone Safari (element fullscreen unsupported) and where blocked. */
  available(): boolean;
  /** doc.fullscreenElement is neither null nor undefined. */
  isActive(): boolean;
  /**
   * When available(): calls doc.documentElement.requestFullscreen({ navigationUI: 'hide' }) SYNCHRONOUSLY inside this
   * call (it consumes the caller's transient user activation), and resolves true when it fulfils, false when it rejects
   * or throws. When not available(): calls nothing and resolves false.
   */
  request(): Promise<boolean>;
  /** When isActive(): doc.exitFullscreen(); resolves when it settles (a rejection is swallowed). Otherwise resolves at once. */
  exit(): Promise<void>;
  /** Adds a 'fullscreenchange' listener on doc; returns the function that removes it. */
  onChange(listener: () => void): () => void;
}
export function createFullscreenPort(
  doc: Pick<Document, 'exitFullscreen' | 'addEventListener' | 'removeEventListener'> & {
    readonly fullscreenEnabled?: boolean;
    readonly fullscreenElement?: Element | null;
    readonly documentElement: Pick<HTMLElement, 'requestFullscreen'>;
  },
): FullscreenPort;

// ---------------------------------------------------------------------------
// src/focus/focusViewStore.ts + useFocusView.ts (1.18.0, B9, design 3.14)
// ---------------------------------------------------------------------------
/**
 * After a fullscreen exit ends focus view, Esc still means "leave focus view" (a no-op by then) for this long, so a
 * browser that delivers the Esc keydown after its fullscreenchange can't have it stop the timer (design 3.14).
 */
export const FOCUS_VIEW_ESC_GRACE_MS = 1000;

export interface FocusViewSnapshot {
  readonly on: boolean;
  /** True only while on AND the document is fullscreen because this store asked. on && !fullscreen = CSS-only. */
  readonly fullscreen: boolean;
}

/**
 * In memory only, one per tab: never stored, never shared between tabs; a reload starts with on false (design 3.14).
 * getSnapshot is referentially stable until `on` or `fullscreen` changes. The store "owns" fullscreen only between a
 * request() that it made resolving true and the next exit or change to not-active; it never exits a fullscreen it
 * didn't request.
 */
export interface FocusViewStore {
  getSnapshot(): FocusViewSnapshot;
  subscribe(listener: () => void): () => void;
  /**
   * Off: snapshot becomes { on: true, fullscreen: false }, listeners are notified, and then, in the same synchronous call,
   * fullscreen.request() when available() and !isActive(). Resolve true while still on: fullscreen true, notify. Resolve
   * true after leave(): exit() at once (owned, then released). Resolve false: stays CSS-only, nothing else. Returns true.
   * Already on: does nothing, returns false.
   */
  enter(): boolean;
  /**
   * On: snapshot becomes { on: false, fullscreen: false }, notify, and fullscreen.exit() when the store owns fullscreen.
   * Returns true. Already off: does nothing (no exit), returns false. Never starts the grace period.
   */
  leave(): boolean;
  /**
   * True while on, and for FOCUS_VIEW_ESC_GRACE_MS (clock.now(), end exclusive) after a fullscreen change to not-active
   * ended focus view. useGlobalShortcuts passes it as ShortcutContext.focusView.
   */
  keysInFocusView(): boolean;
}
/**
 * Subscribes to fullscreen.onChange once. On a change: if the store owns fullscreen and !isActive(), it releases
 * ownership and, if on, turns off as leave() does (without calling exit) and starts the grace period. Any other change
 * is ignored.
 */
export function createFocusViewStore(deps: { fullscreen: FullscreenPort; clock: Clock }): FocusViewStore;

/** Snapshot plus actions; re-renders when the snapshot changes. Announcements and focus moves are App's (design 3.14). */
export function useFocusView(): {
  readonly on: boolean;
  readonly fullscreen: boolean;
  enter(): void;
  leave(): void;
  /** leave() when on, else enter(). */
  toggle(): void;
};

// ---------------------------------------------------------------------------
// src/platform/wakeLock.ts (1.19.0, B26, design 3.15)
// ---------------------------------------------------------------------------
/**
 * The Screen Wake Lock API of one navigator, injected so keep-awake is testable. Holds at most one 'screen' sentinel.
 * Never throws, never rejects, never logs, never reads the user agent.
 */
export interface WakeLockPort {
  /** typeof nav.wakeLock?.request === 'function'. False in jsdom, Firefox < 126 and Safari < 16.4. */
  available(): boolean;
  /** The port keeps a sentinel and its `released` is false (the browser sets it true when the tab is hidden). */
  isHeld(): boolean;
  /**
   * Marks the lock wanted. Held: resolves true and calls nothing. A request pending: returns that same promise and calls
   * nothing. Not available(): resolves false and calls nothing. Otherwise calls nav.wakeLock.request('screen')
   * SYNCHRONOUSLY inside this call (WebKit needs the caller's transient activation for the first lock; design 3.15.2)
   * and, when it fulfils: still wanted -> keeps the sentinel, resolves true; release() was called since and no acquire()
   * after it -> calls sentinel.release() at once (errors swallowed), keeps nothing, resolves false. Rejects or throws ->
   * resolves false.
   */
  acquire(): Promise<boolean>;
  /**
   * Marks the lock unwanted and drops any kept sentinel. When that sentinel's `released` is false, calls its release()
   * once (a rejection or throw is swallowed) and resolves when that settles. Otherwise calls nothing and resolves at once
   * (a pending request is released when it fulfils, see acquire).
   */
  release(): Promise<void>;
}
export function createWakeLockPort(nav: {
  readonly wakeLock?: {
    request(type: 'screen'): Promise<{ readonly released: boolean; release(): Promise<void> }>;
  };
}): WakeLockPort;

// ---------------------------------------------------------------------------
// src/focus/keepAwake.ts (1.19.0, B26, design 3.15)
// ---------------------------------------------------------------------------
/**
 * Holds a screen wake lock exactly while focus view is on and the tab is visible, whatever the timer does (Q54).
 * - Subscribes to focusView once and remembers the last `on`. `on` false -> true: wakeLock.acquire(), synchronously inside
 *   the notification, so before FocusViewStore.enter() calls fullscreen.request() (1.18.0 order: notify, then request),
 *   while the click or keydown activation is unconsumed. `on` true -> false (any way out, including a fullscreen exit):
 *   wakeLock.release(). A notification with the same `on` (fullscreen granted) calls nothing.
 * - visibility.onWake: wakeLock.acquire() when focusView.getSnapshot().on, visibility.isVisible() and
 *   !wakeLock.isHeld(); otherwise nothing.
 * - Focus view already on at start: acquire() at once.
 * - Ignores acquire()'s result. Never announces, logs, throws or touches storage; no setting (Q55).
 * Returns stop(): unsubscribes from both and calls wakeLock.release().
 */
export function startKeepAwake(deps: {
  focusView: FocusViewStore;
  wakeLock: WakeLockPort;
  visibility: VisibilitySource;
}): () => void;

// ---------------------------------------------------------------------------
// src/alerts/tabIndicator.ts (1.20.0, B6, design 3.16, ADR 0011)
// ---------------------------------------------------------------------------
/**
 * Eighths of the ring drawn (1.21.0): with ProgressDirection 'drain', the eighths left (8 = full ring); with 'fill', the
 * eighths elapsed (0 = the start icon, a dot at 12 o'clock).
 */
export type TabIconStep = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type TabIcon = 'idle' | 'alert' | TabIconStep;
/** null = no badge (clearAppBadge); 'flag' = setAppBadge() with no argument; number = setAppBadge(n). */
export type TabBadge = number | 'flag' | null;
export interface TabIndicator {
  readonly icon: TabIcon;
  readonly badge: TabBadge;
}
/** Progress-only updates happen at most this often (design 3.16.2). */
export const TAB_INDICATOR_INTERVAL_MS = 10_000;

/**
 * Pure, never throws. With r = remainingMs(state, now) and s = the state's segmentMs:
 * - idle (with or without a missed note): { icon: 'idle', badge: null }.
 * - ringing: { icon: 'alert', badge: 'flag' }.
 * - running or paused: left = clamp(Math.ceil((8 * r) / s), 1, 8) (8 when s is not > 0), so a just-started timer
 *   (r === s) is 8 and 1 shows for the last eighth down to r === 0. icon = left for 'drain', 8 - left for 'fill' (1.21.0,
 *   follows the progress bar, B20), so the two directions change step at the same moments. badge = max(1,
 *   Math.ceil(r / 60_000)) (whole minutes left, rounded up) for both directions. Never reads the label.
 */
export function tabIndicatorFor(state: TimerState, now: number, direction: ProgressDirection): TabIndicator;

/**
 * File name under public/icons/ (manifest purpose 'favicon'): 'idle' -> 'favicon.svg', 'alert' -> 'favicon-alert.svg',
 * n -> `favicon-progress-${n}.svg`. Pure.
 */
export function tabIconFile(icon: TabIcon): string;

/** Browser side. Never throws, never rejects, never logs, never reads the user agent. */
export interface TabIndicatorPort {
  /**
   * The first doc.querySelector('link[rel="icon"]'): sets its href attribute to base + 'icons/' + file when the
   * attribute differs. No link: does nothing (never creates one).
   */
  setIcon(file: string): void;
  /**
   * Badging API, feature-detected (typeof nav.setAppBadge / nav.clearAppBadge === 'function'), called as methods of nav.
   * null -> nav.clearAppBadge(); 'flag' -> nav.setAppBadge(); n -> nav.setAppBadge(n). Missing API: nothing. A
   * synchronous throw or a rejected promise is swallowed.
   */
  setBadge(badge: TabBadge): void;
}
export function createTabIndicatorPort(deps: {
  doc: Pick<Document, 'querySelector'>;
  nav: { setAppBadge?: (contents?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  base: string; // import.meta.env.BASE_URL, ends with '/'
}): TabIndicatorPort;

/**
 * Keeps the tab icon and app badge in step with the timer (design 3.16.2). Remembers the last icon applied (starts as
 * 'idle', what index.html shows) and the last badge applied (starts unset). apply() = tabIndicatorFor(timer state,
 * clock.now(), settings.getSnapshot().progressDirection); port.setIcon(tabIconFile(icon)) only when icon differs from the last; port.setBadge(badge) only when
 * badge differs from the last (so the first apply always sets the badge: null at boot clears a stale badge).
 * - At start: apply().
 * - timer.subscribe: apply() only when getSnapshot().state is a different object from the last state seen (start,
 *   pause, resume, reset, adjust, ring, stop, adoption from another tab); display ticks with the same state do nothing.
 * - While the state is running, one scheduler timeout of TAB_INDICATOR_INTERVAL_MS is armed; when it fires: apply()
 *   and re-arm. Any apply() from a state change re-arms it from that moment. Not running: no timeout is armed.
 * - settings.subscribe (1.21.0): apply() only when progressDirection differs from the one last applied.
 * - visibility.onWake: apply().
 * 2.0.0 (B16): "timer state" above is leadTimer(snapshot.timers)?.state, or one constant idle state when there is none, so
 * the icon and badge show the alert while any timer rings, else the next timer to ring.
 * Returns stop(): clears the timeout, unsubscribes all three, then port.setIcon('favicon.svg') if the last icon was not
 * 'idle' and port.setBadge(null).
 */
export function startTabIndicator(deps: {
  timer: Pick<TimerController, 'getSnapshot' | 'subscribe'>;
  settings: Pick<SettingsStore, 'getSnapshot' | 'subscribe'>; // 1.21.0
  clock: Clock;
  scheduler: Scheduler;
  visibility: VisibilitySource;
  port: TabIndicatorPort;
}): () => void;

// ---------------------------------------------------------------------------
// src/theme/theme.ts + useTheme.ts
// ---------------------------------------------------------------------------
export type ResolvedTheme = 'light' | 'dark';
export function resolveTheme(setting: ThemeSetting, prefersDark: boolean): ResolvedTheme;
/** Sets data-theme and style.colorScheme on the root element (CSSOM only, CSP-safe). */
export function applyTheme(root: HTMLElement, theme: ResolvedTheme): void;
/** Subscribes to (prefers-color-scheme: dark) and applies the resolved theme. */
export function useTheme(setting: ThemeSetting): ResolvedTheme;

// src/theme/initTheme.ts — a function, no import side effects. main.tsx calls it before createRoot (design 3.8, F19).
/**
 * Reads only `theme` from chronograph.settings (missing/invalid/throwing getItem -> 'system'), resolves and applies it.
 * A stored string longer than 65_536 chars (the AppStorage cap) is ignored without parsing -> 'system'.
 */
export function initTheme(deps: {
  getItem: (key: string) => string | null; // localStorage.getItem; may throw when storage is blocked
  prefersDark: () => boolean;
  root: HTMLElement;
}): ResolvedTheme;

// src/theme/breakpoints.ts (1.6.0) — the ONLY source of layout breakpoints (design 7.1). CSS custom properties can't be
// used in @media conditions, so CSS copies a MEDIA string verbatim and tests/theme/tokens-usage.test.ts accepts an
// @media prelude with a length in it only when it equals one of these values. No other module may build a media query.
/** Viewport widths in CSS px where a layout starts. Phone is 360..639, tablet 640..1023, desktop 1024 and up. */
export const BREAKPOINTS_PX: { readonly tablet: 640; readonly desktop: 1024 };
/** The sanctioned media queries, exact strings. Desktop is the base layout; override downwards. */
export const MEDIA: {
  readonly phone: '(max-width: 639.98px)';
  readonly tablet: '(min-width: 640px) and (max-width: 1023.98px)';
  readonly desktop: '(min-width: 1024px)';
  readonly tabletUp: '(min-width: 640px)';
  readonly belowDesktop: '(max-width: 1023.98px)';
};
export type Layout = 'phone' | 'tablet' | 'desktop';
/**
 * Current layout for components whose STRUCTURE differs by layout (e.g. RecentsSheet on phone). Pure styling belongs in
 * CSS with a MEDIA string. 'phone' if matchMedia(MEDIA.phone) matches, else 'desktop' if matchMedia(MEDIA.desktop)
 * matches, else 'tablet'. 'desktop' when window.matchMedia is not a function (jsdom without a stub). Subscribes to
 * 'change' on both lists through useSyncExternalStore; the snapshot is the Layout string, so it re-renders only when the
 * layout changes. Unsubscribes on unmount.
 */
export function useLayout(): Layout;

// ---------------------------------------------------------------------------
// src/input/shortcuts.ts (pure) + useGlobalShortcuts.ts
// ---------------------------------------------------------------------------
export interface KeyLike {
  readonly key: string;
  readonly code: string;             // 'Digit1'..'Digit0' used for Alt and Alt+Shift shortcuts (layout and Option change `key`)
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly repeat: boolean;
  readonly isComposing: boolean;
}

export interface ShortcutContext {
  readonly target: 'command-bar' | 'text-input' | 'interactive' | 'other';
  readonly modalOpen: boolean;       // any open <dialog>: settings, time's-up alert, Rename timer (1.16.0, B10), Clear recent timers (1.17.0, B12)
  /**
   * 2.0.0 (B16): the status of the timer the key would act on, shortcutTimer(...)?.state.status, or 'idle' when there is
   * none (no timers, or several and focus in none of them), so Space and Esc then return null. Shape unchanged.
   */
  readonly status: TimerState['status'];
  /**
   * 1.15.0 (B8). Whether plain Alt+digit restarts cards. useGlobalShortcuts passes !services.device.altDigitsTaken.
   * Alt+Shift+digit restarts cards whatever this is.
   */
  readonly altDigits: boolean;
  /**
   * 1.18.0 (B9). services.focusView.keysInFocusView(), read at keydown time (never a value captured at render): focus
   * view is on, or a fullscreen exit ended it less than FOCUS_VIEW_ESC_GRACE_MS ago.
   */
  readonly focusView: boolean;
}

export type ShortcutAction =
  | { readonly type: 'focusBar'; readonly insert: string | null } // printable char typed outside the bar, or '/'
  | { readonly type: 'togglePause' }
  | { readonly type: 'stop' }
  | { readonly type: 'restartRecent'; readonly index: number }    // 0..9 = useRecents().items index; digit 0 -> 9
  | { readonly type: 'toggleFocusView' }                          // 1.18.0 (B9): Alt+Shift+F
  | { readonly type: 'leaveFocusView' };                          // 1.18.0 (B9): Esc while ctx.focusView

/**
 * Returns null when the key must keep its default behaviour. Full table in the design doc (2.3).
 * - Returns null whenever isComposing (checked first) or modalOpen: the native <dialog> handles Esc (settings close,
 *   alert Stop).
 * - Returns null for Enter and Esc when target is 'command-bar' and !ctx.focusView: CommandBar handles them itself
 *   (start; clear + blur).
 * - 1.18.0 (B9). Esc with repeat -> null, always (holding Esc can't leave focus view and then stop the timer).
 * - 1.18.0 (B9). Esc, !repeat, ctx.focusView -> { type: 'leaveFocusView' } for every target and status. Never 'stop'.
 * - Esc, !repeat, !ctx.focusView, target 'text-input', 'interactive' or 'other', no modal, status running|paused ->
 *   { type: 'stop' }.
 * - 1.15.0 (B8). restartRecent, for any target and status (focus view or not), exactly when altKey, !ctrlKey,
 *   !metaKey, !repeat, code is 'Digit0'..'Digit9' (never a Numpad code; `key` is not read), and either shiftKey or
 *   ctx.altDigits. index = (digit + 9) % 10.
 * - 1.18.0 (B9). toggleFocusView, for any target and status, exactly when altKey, shiftKey, !ctrlKey, !metaKey, !repeat
 *   and code is 'KeyF' (`key` is not read: Option+Shift+F gives 'Ï' on a US Mac). Plain Alt+KeyF -> null (Chrome's app
 *   menu on Windows and Linux keeps it).
 * - Any other key with altKey -> null (so with altDigits false, plain Alt+digit is not prevented and the browser or
 *   desktop keeps it).
 * - 1.18.0 (B9). With ctx.focusView, '/' and printable characters -> null (the command bar is hidden; the key is not
 *   prevented). Space is unchanged.
 * - Returns null on key repeat for Space and the Alt rows.
 */
export function resolveShortcut(event: KeyLike, ctx: ShortcutContext): ShortcutAction | null;
/**
 * 1.15.0 (B8). The aria-keyshortcuts value of the Restart button of card `index` (0..9), N = (index + 1) % 10:
 * `Alt+Shift+N Alt+N` when altDigits, else `Alt+Shift+N`. null when index is not an integer in 0..9. Pure.
 */
export function restartKeyShortcuts(index: number, altDigits: boolean): string | null;
/**
 * 2.0.0 (B16, design 3.17.5). The timer that Space and Esc act on. Pure. One timer: that timer, whatever has focus (as
 * 1.21.0). Several: the one whose id is focusedId (the data-timer-id of the tile containing event.target), else null. No
 * timers: null.
 */
export function shortcutTimer<T extends ActiveTimer>(timers: readonly T[], focusedId: string | null): T | null;
/**
 * 2.0.0. useGlobalShortcuts drops an Esc that would stop a timer when TimersSnapshot.lastDropAtMs is less than this long
 * ago (not prevented, nothing announced), so a double Esc stops one timer, never a second one that became the only timer,
 * and an Esc meant for a timer that another tab just stopped never reaches the one that is left.
 */
export const ESC_STOP_GRACE_MS = 1_000;
/**
 * 2.0.0: builds ctx.status from shortcutTimer(useTimers().timers, focused tile id) at keydown, and 'stop'/'togglePause'
 * act on that timer's id; after a stop by Esc, focusTimer() (design 3.17.6).
 */
export function useGlobalShortcuts(): void;

// ---------------------------------------------------------------------------
// src/pwa/usePwaStatus.ts, useOnlineStatus.ts
// ---------------------------------------------------------------------------
/**
 * registerType 'prompt' (ADR 0004). update() reloads THIS tab only (1.8.0, design 3.10): useRegisterSW gets an
 * onNeedReload that reloads only if this tab's update() was called; in any other tab it just notes that the new
 * worker already controls the page (needRefresh stays true), and a later update() there reloads directly.
 */
export function usePwaStatus(): {
  readonly offlineReady: boolean;
  readonly needRefresh: boolean;
  update(): Promise<void>;
  dismiss(): void;
};
export function useOnlineStatus(): boolean; // navigator.onLine + online/offline events (informational only)

// ---------------------------------------------------------------------------
// src/app/services.tsx  (composition root and DI)
// ---------------------------------------------------------------------------
export interface AppServices {
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly visibility: VisibilitySource;
  readonly storage: AppStorage;
  readonly manifest: AssetManifest;
  readonly settings: SettingsStore;
  readonly recents: RecentsStore;
  readonly presets: PresetsStore;      // 1.13.0 (B7)
  readonly timer: TimerController;
  readonly audio: AudioService;
  readonly notifier: Notifier;
  readonly device: DeviceTraits;       // 1.14.0 (B24): detectDevice(window.navigator) in createBrowserServices
  /** 1.18.0 (B9): createFocusViewStore({ fullscreen: createFullscreenPort(win.document), clock }) in createBrowserServices. */
  readonly focusView: FocusViewStore;
  readonly announce: (message: string) => void; // writes to the polite live region
}
/**
 * 1.14.0: options.sessionPolicy (default AUDIO_SESSION_POLICY) exists so tests can run the root under both policies.
 * 1.19.0 (B26, design 3.15): right after creating focusView it calls, once,
 * startKeepAwake({ focusView, wakeLock: createWakeLockPort(win.navigator), visibility }) and discards the stop function
 * (the browser releases the lock when the page unloads). AppServices and the fake services are unchanged.
 * 1.20.0 (B6, design 3.16): right after creating the timer controller it calls, once, startTabIndicator({ timer, settings (1.21.0), clock,
 * scheduler, visibility, port: createTabIndicatorPort({ doc: win.document, nav: win.navigator,
 * base: import.meta.env.BASE_URL }) }) and discards the stop function. AppServices and the fake services are unchanged.
 * 2.0.0 (B16): the controller gets newId: () => win.crypto.randomUUID() and onRingingChange: (r) => alarm.update(r);
 * setArmed(timers.length > 0); the disposer calls alarm.update([]). AppServices is unchanged (timer is the new
 * TimerController). The fake services' harness takes an option `capacity` until B16j and a UUID-shaped id factory.
 */
export function createBrowserServices(
  win: Window,
  options?: { readonly sessionPolicy?: AudioSessionPolicy },
): AppServices;
export function AppServicesProvider(props: { services: AppServices; children: React.ReactNode }): React.JSX.Element;
export function useServices(): AppServices; // throws outside the provider (programming error)

// ---------------------------------------------------------------------------
// Component seams (1.8.0). Only the components that the composition root (src/main.tsx) or another task wires up are
// listed; every other component's props are private to the task that owns it.
// ---------------------------------------------------------------------------

// src/components/Toasts/Toasts.tsx
/** The shape usePwaStatus returns. Declared here (F19); F20 may move it next to usePwaStatus, same type. */
export type PwaStatus = ReturnType<typeof usePwaStatus>;
/** How long "Ready to work offline" stays, in ms (design 2.1). */
export const OFFLINE_READY_MS = 6000;
/**
 * The one role="status" region, always mounted. "Ready to work offline" once (hides after OFFLINE_READY_MS through
 * services.scheduler). "New version ready" with Reload (pwa.update()) and Dismiss (pwa.dismiss()) only while
 * no timer is set (useTimers().timers.length === 0; 1.8.0, design 2.1). Must be rendered inside AppServicesProvider.
 * 2.0.0 (B16): a third toast, data-testid "toast-timers-full", "4 timers are going. Stop one to start another." with a
 * Dismiss button ("Dismiss timers message"), shown from the first time refusedStarts grows until Dismiss or until fewer
 * than MAX_TIMERS are set; a later refusal shows it again and remounts its text so it is spoken again.
 */
export function Toasts(props: { readonly pwa: PwaStatus }): React.JSX.Element;

// src/components/ErrorBoundary/ErrorBoundary.tsx (class component; outermost, OUTSIDE AppServicesProvider)
/**
 * Render errors show a fallback <main> (data-testid="error-fallback") with no error text: "Reload" calls reload();
 * "Reset saved data" calls storage.forceRemove for settingsKey, displayKey (1.12.0), recentsKey, pinsKey and
 * presetsKey (1.13.0), timersKey (2.0.0) and activeKey, then reload().
 * componentDidCatch logs with console.error only (T7).
 */
export class ErrorBoundary extends React.Component<{
  readonly children: React.ReactNode;
  readonly storage: AppStorage;  // used only by "Reset saved data"
  readonly reload: () => void;   // window.location.reload() in main.tsx
}> {}

// src/app/App.tsx
/**
 * Page assembly (design 2). Must be rendered inside AppServicesProvider. usePwa is called as a hook, so it must be a
 * stable function: main.tsx passes an inert hook (offlineReady and needRefresh false, update resolves, dismiss no-op)
 * until F20 passes usePwaStatus. App owns the audio unlock listeners (design 3.6) and mounts TimesUpAlert for the
 * page's lifetime.
 * 1.18.0 (B9, design 3.14). App owns focus view's page effects: while useFocusView().on it hides TopBar, CommandBar and
 * RecentsArea with the `hidden` attribute (kept mounted), sets data-focus-view="on" on the shell and renders the
 * "Leave focus view" button. On every change of `on` after mount it announces exactly "Focus view on" or "Focus view
 * off" once, whatever caused it (button, key or fullscreen exit), and moves focus: on -> the CountdownBlock section;
 * off -> #focus-view-enter, unless a dialog is open.
 * 2.0.0 (B16): "the CountdownBlock section" is focusTimer(id of the tile holding focus, if any).
 */
export function App(props: { readonly usePwa: () => PwaStatus }): React.JSX.Element;

// src/app/frameGuard.ts  (pure; 1.9.0, design 3.12)
/**
 * True when this document is not the top-level browsing context: win.top !== win.self. Also true when win.top is
 * null or reading it throws. GitHub Pages can't send frame-ancestors / X-Frame-Options (design 8.1).
 */
export function isFramed(win: { readonly top: unknown; readonly self: unknown }): boolean;

// src/components/FramedNotice/FramedNotice.tsx  (1.9.0, design 3.12)
/**
 * Rendered by main.tsx instead of the app when isFramed(window). <main data-testid="framed-notice"> with an h1
 * "Chronograph", the text "Chronograph can't run inside another page." and a link "Open Chronograph" to href with
 * target="_blank" rel="noopener noreferrer". Needs no services (rendered outside AppServicesProvider).
 */
export function FramedNotice(props: { readonly href: string }): React.JSX.Element;
```

Composition in `src/main.tsx` (F19; F20 changes only the `usePwa` argument; F20b adds the frame branch, 1.9.0):
`initTheme(...)`, then if `isFramed(window)`: `createRoot(root).render(StrictMode > FramedNotice(href =
new URL(import.meta.env.BASE_URL, window.location.origin).href))` and nothing else (no services, no SW registration).
The href is the app's own origin plus the build-time base, a fixed URL. It is never `window.location.href`: in a
frame that is the URL the framer chose, so its query and fragment would be carried into the new tab (1.9.1). The
origin comes from `location.origin`, never `window.origin` or `self.origin`: in a sandboxed frame without
`allow-same-origin` the document's origin is opaque and those serialise to `"null"`, which `new URL` rejects as a base,
while `location.origin` is derived from the URL and stays `https://<host>`. Otherwise
`StrictMode > ErrorBoundary(storage = services.storage, reload) > AppServicesProvider(services) > App(usePwa)`, where
`services = createBrowserServices(window)` is created once, after `initTheme` and before `createRoot`.

## Stable DOM hooks for e2e

Playwright selects by role and accessible name first. Where that's ambiguous, these `data-testid`s are part of the contract:

| testid | Element |
|---|---|
| `countdown-digits` | the large remaining-time text; since 2.0.0 one per timer tile, in tile order |
| `data-timer-id` (attribute) | 2.0.0 (B16): on each timer tile's `section`, its timer id. Read by `focusTimer` and `useGlobalShortcuts` (the only app code that reads it) and by e2e |
| `timers-heading` | 2.0.0: `id` and `data-testid` of the visually hidden `h1` ("2 timers") rendered only while two or more timers are set |
| `times-up-row` | 2.0.0: each ringing timer's row in the `times-up` alert, in ringing order, with `data-timer-id` |
| `toast-timers-full` | 2.0.0: the "4 timers are going" toast |
| `parse-preview` | live preview under the command bar |
| `recent-card` | each recents card in screen order: pinned first, then newest first. Since 1.13.0 (B4) it carries `data-pinned="true"` or `"false"`; inert, never read by app code |
| `status-offline` | offline chip |
| `status-storage` | "Not saving" chip |
| `times-up` | time's-up alertdialog |
| `framed-notice` | the `<main>` shown instead of the app inside a frame (1.9.0) |
| `sound-check-notice` | the dismissible sound check notice inside CountdownBlock (1.14.0, B24); each `li` carries `data-check` = its `SoundCheckId` (inert, never read by app code) |
| `settings-sound-check` | the "Sound check" block in Settings > Alarm sound (1.14.0, B24); each `li` carries `data-check` |
| `keyboard-shortcuts` | the "Keyboard shortcuts" `details` in Settings (1.15.0, B8; rows and text in design 2.3) |
| `focus-view-enter` | the "Focus view" button in TopBar (1.18.0, B9); also `id="focus-view-enter"`, where focus returns on leaving |
| `focus-view-leave` | the "Leave focus view" button, rendered only in focus view (1.18.0, B9) |
| `app-shell` | the shell `div` around TopBar and `main` (1.18.0, B9); carries `data-focus-view="on"` in focus view (absent otherwise). Read by CSS and e2e only; app code never reads it |
| `background-photo` | the photo element of the current (incoming) Background layer; since 1.12.0 (B18) it carries `data-background-id` = the manifest id it shows, so e2e can follow rotation without parsing hashed URLs. The attribute is inert; never read by app code |
