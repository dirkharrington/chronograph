# Chronograph module contract

- Contract version: **1.1.0** (see `contracts/CHANGELOG.md`)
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
export const MAX_INPUT_LENGTH = 80;        // command bar maxLength; longer input -> 'input-too-long'
export const MAX_LABEL_LENGTH = 40;        // code points, after normalisation
export const MIN_SECONDS = 1;
export const MAX_SECONDS = 86_400;         // 24 h (open question Q11)

export type ParseError =
  | 'empty'            // blank after trimming
  | 'input-too-long'   // > MAX_INPUT_LENGTH code points
  | 'no-duration'      // no prefix or suffix parses as a duration
  | 'zero'             // duration rounds to 0 s
  | 'too-long'         // duration > MAX_SECONDS
  | 'label-too-long';  // label > MAX_LABEL_LENGTH after normalisation

export type ParseResult =
  | { ok: true; seconds: number; label: string | null }
  | { ok: false; error: ParseError };

/** Grammar and examples: docs/architecture/chronograph.md "parseDuration grammar". */
export function parseDuration(input: string): ParseResult;

/** Human duration for previews, cards and announcements: 240 -> "4 min", 90 -> "1 min 30 s", 5400 -> "1 h 30 min", 45 -> "45 s". */
export function formatDuration(seconds: number): string;

/** Countdown digits. Rounds UP to whole seconds: 239_001 -> "4:00", 59_000 -> "0:59", 5_400_000 -> "1:30:00", 0 -> "0:00". */
export function formatClock(ms: number): string;

/** Normalise a label: trim, collapse whitespace, drop \p{Cc}. Returns null for an empty result. */
export function normaliseLabel(raw: string): string | null;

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
  | { readonly type: 'addMinute'; readonly now: number };

/** Transition table in the design doc. Ignored events return the SAME state object (===). */
export function timerReducer(state: TimerState, event: TimerEvent): TimerState;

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
export function restoreTimer(persisted: TimerState, now: number): RestoreResult;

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
  /** Subscribes to window 'storage' events; delivers key + newValue. */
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
  readonly key: 'chronograph.settings' | 'chronograph.recents' | 'chronograph.active';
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
 * - Memory mode: ANY backend failure (getBackend throws or returns null, probe fails, getItem/setItem/removeItem throws)
 *   switches to in-memory mode for the rest of the session: status becomes 'unavailable' and status listeners fire on the switch.
 *   Values already in the backend are NOT copied to memory; later reads see only what this session wrote since the switch.
 *   A failing read returns the fallback.
 * - Write protection: a key is write-protected when a decode (read or external change) finds version > currentVersion.
 *   It is lifted when a later decode finds the key absent or at a supported version (<= currentVersion). Oversized,
 *   unparsable or version-less payloads leave the protection state unchanged. write AND remove skip protected keys.
 */
export interface AppStorage {
  readonly status: StorageStatus;
  /** Never throws. Oversize (> 65_536 chars), unparsable, invalid -> fallback. Newer version -> fallback and key is write-protected. */
  read<T>(key: PersistedKey<T>): T;
  /** Never throws. On failure switches to in-memory mode and status becomes 'unavailable'. Skips write-protected keys. */
  write<T>(key: PersistedKey<T>, value: T): void;
  /** Never throws. Skips write-protected keys. On failure switches to in-memory mode (as write). Generic: see PersistedKey. */
  remove<T>(key: PersistedKey<T>): void;
  /**
   * Another tab changed the key; delivers the decoded value (fallback if removed or invalid), applying the same
   * write-protection rules as read. A storage event with a null key (another tab called clear()) delivers the fallback
   * to every listener of every key. Listeners keep firing in memory mode.
   */
  onExternalChange<T>(key: PersistedKey<T>, listener: (value: T) => void): () => void;
  subscribeStatus(listener: () => void): () => void;
}

export function createAppStorage(deps: {
  getBackend: () => KeyValueBackend | null; // may throw SecurityError; caught
  events: StorageEventSource;
}): AppStorage;

// src/storage/keys.ts
export const settingsKey: PersistedKey<Settings>;
export const recentsKey: PersistedKey<readonly RecentTimer[]>;
export const activeKey: PersistedKey<TimerState>; // 'idle' is encoded by removing the key

// ---------------------------------------------------------------------------
// src/timer/timerController.ts + useTimer.ts
// ---------------------------------------------------------------------------
export interface TimerView {
  readonly state: TimerState;
  readonly remainingMs: number;      // updated once per displayed second while visible
  readonly progress: number;         // 0..1
  readonly missed: MissedTimer | null;
}

export interface TimerActions {
  start(timer: TimerSpec): void;     // also records the timer in recents (see useTimerActions)
  pause(): void;
  resume(): void;
  togglePause(): void;               // running -> paused, paused -> running, otherwise no-op
  reset(): void;                     // running|paused -> paused at full duration
  stop(): void;                      // running|paused|ringing -> idle
  addMinute(): void;                 // ringing -> running for 60 s
  dismissMissed(): void;
}

export interface TimerController extends TimerActions {
  getSnapshot(): TimerView;
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

export function createTimerController(deps: {
  clock: Clock;
  scheduler: Scheduler;
  visibility: VisibilitySource;
  storage: AppStorage;               // reads/writes activeKey, follows onExternalChange
  onRingStart: (timer: TimerSpec, endedAtMs: number) => void;
  onRingStop: () => void;
}): TimerController;

/** React binding: the current view, re-rendering at most once per displayed second. */
export function useTimer(): TimerView;
/** start() records the timer in recents first, then starts it. */
export function useTimerActions(): TimerActions;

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

export interface RecentsStore {
  getSnapshot(): readonly RecentTimer[];
  subscribe(listener: () => void): () => void;
  add(spec: TimerSpec): void;
  remove(id: string): void;
}
export function createRecentsStore(deps: { storage: AppStorage; clock: Clock; newId: IdFactory }): RecentsStore;

export function useRecents(): {
  readonly items: readonly RecentTimer[];
  remove(id: string): void;
  /** Starts items[index] (0-based) through useTimerActions().start. No-op if out of range. */
  restart(index: number): void;
};

// ---------------------------------------------------------------------------
// src/settings/settingsStore.ts + useSettings.ts
// ---------------------------------------------------------------------------
export type ThemeSetting = 'light' | 'dark' | 'system';

export interface Settings {
  readonly soundId: string;          // manifest sound id
  readonly volume: number;           // 0..100
  readonly backgroundId: string;     // manifest background id or 'plain'
  readonly theme: ThemeSetting;
  readonly notificationsEnabled: boolean;
}

/** soundId/backgroundId from manifest.defaults, volume 70, theme 'system', notificationsEnabled false. */
export const DEFAULT_SETTINGS: Settings;

export interface SettingsStore {
  getSnapshot(): Settings;
  subscribe(listener: () => void): () => void;
  /** Clamps volume, replaces unknown ids with defaults, then persists. */
  update(patch: Partial<Settings>): void;
}
export function createSettingsStore(deps: { storage: AppStorage; manifest: AssetManifest }): SettingsStore;

export function useSettings(): { readonly settings: Settings; update(patch: Partial<Settings>): void };

// ---------------------------------------------------------------------------
// src/assets/assets.ts
// ---------------------------------------------------------------------------
export interface SoundAsset {
  readonly id: string;
  readonly title: string;
  readonly loopGapMs: number;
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

export type AudioStatus = 'locked' | 'ready' | 'unsupported';

export interface AudioService {
  getStatus(): AudioStatus;
  subscribe(listener: () => void): () => void;
  /** Call from a user gesture. Creates/resumes the context, plays a silent buffer, starts any pending loop. */
  unlock(): Promise<void>;
  /** Plays once (no gap/loop), cancelling any earlier preview. Never interrupts a ringing loop. */
  preview(soundId: string, volume: number): Promise<void>;
  /** Loops sound + loopGapMs until stop(). If locked, remembered and started on unlock(). */
  startLoop(soundId: string, volume: number): Promise<void>;
  setVolume(volume: number): void;   // 0..100, applies to the playing loop/preview
  stop(): void;                      // stops loop, preview and any pending loop
}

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
export const synthRecipes: Readonly<Record<string, SynthRecipe>>;

export function createAudioService(deps: {
  createContext: () => AudioContextLike | null;                       // null -> 'unsupported'
  createOfflineContext: (lengthFrames: number, sampleRate: number) => OfflineAudioContextLike;
  fetchSound: (url: string) => Promise<ArrayBuffer>;                   // same-origin, served from SW precache
  manifest: AssetManifest;
  recipes: Readonly<Record<string, SynthRecipe>>;
}): AudioService;

// ---------------------------------------------------------------------------
// src/alerts/notifier.ts, titleFlasher.ts, alarm.ts
// ---------------------------------------------------------------------------
export type NotifyPermission = 'default' | 'granted' | 'denied' | 'unsupported';

export interface Notifier {
  permission(): NotifyPermission;
  /** Must be called from a user gesture (settings toggle). */
  request(): Promise<NotifyPermission>;
  /** No-op unless permission is 'granted'. Uses new Notification(); falls back to registration.showNotification(). */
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
   * Alert title: `Time's up: <label>`, or `Time's up` when label is null. Base defaults to `Chronograph`.
   */
  start(label: string | null): void;
  stop(): void; // cancels flashing and restores the current base title
  /** Sets the base. Applied to document.title at once unless the alert title is showing; then it shows at the next flip. */
  setBase(title: string): void;
}
export function createTitleFlasher(deps: { doc: Pick<Document, 'title'>; scheduler: Scheduler }): TitleFlasher;

/** Glue called by the timer controller's onRingStart/onRingStop. */
export interface Alarm {
  ring(timer: TimerSpec): void;      // audio.startLoop(settings), titleFlasher.start, notifier.show if hidden && enabled
  silence(): void;                   // audio.stop, titleFlasher.stop, notifier.close
}
export function createAlarm(deps: {
  audio: AudioService;
  notifier: Notifier;
  titleFlasher: TitleFlasher;
  visibility: VisibilitySource;
  getSettings: () => Settings;
}): Alarm;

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
/** Reads only `theme` from chronograph.settings (missing/invalid/throwing getItem -> 'system'), resolves and applies it. */
export function initTheme(deps: {
  getItem: (key: string) => string | null; // localStorage.getItem; may throw when storage is blocked
  prefersDark: () => boolean;
  root: HTMLElement;
}): ResolvedTheme;

// ---------------------------------------------------------------------------
// src/input/shortcuts.ts (pure) + useGlobalShortcuts.ts
// ---------------------------------------------------------------------------
export interface KeyLike {
  readonly key: string;
  readonly code: string;             // 'Digit1'..'Digit0' used for Alt shortcuts (Option on Mac changes `key`)
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly repeat: boolean;
  readonly isComposing: boolean;
}

export interface ShortcutContext {
  readonly target: 'command-bar' | 'text-input' | 'interactive' | 'other';
  readonly modalOpen: boolean;       // settings dialog or time's-up alert
  readonly status: TimerState['status'];
}

export type ShortcutAction =
  | { readonly type: 'focusBar'; readonly insert: string | null } // printable char typed outside the bar, or '/'
  | { readonly type: 'togglePause' }
  | { readonly type: 'stop' }
  | { readonly type: 'restartRecent'; readonly index: number };   // 0..9; Alt+0 -> 9

/**
 * Returns null when the key must keep its default behaviour. Full table in the design doc (2.3).
 * - Returns null for Enter and Esc when target is 'command-bar': CommandBar handles them itself (start; clear + blur).
 * - Returns null whenever modalOpen: the native <dialog> handles Esc (settings close, alert Stop).
 * - Esc with target 'text-input', 'interactive' or 'other', no modal, status running|paused -> { type: 'stop' }.
 * - Returns null on key repeat for Space and Alt+digit, and whenever isComposing.
 */
export function resolveShortcut(event: KeyLike, ctx: ShortcutContext): ShortcutAction | null;
export function useGlobalShortcuts(): void;

// ---------------------------------------------------------------------------
// src/pwa/usePwaStatus.ts, useOnlineStatus.ts
// ---------------------------------------------------------------------------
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
  readonly timer: TimerController;
  readonly audio: AudioService;
  readonly notifier: Notifier;
  readonly announce: (message: string) => void; // writes to the polite live region
}
export function createBrowserServices(win: Window): AppServices;
export function AppServicesProvider(props: { services: AppServices; children: React.ReactNode }): React.JSX.Element;
export function useServices(): AppServices; // throws outside the provider (programming error)
```

## Stable DOM hooks for e2e

Playwright selects by role and accessible name first. Where that's ambiguous, these `data-testid`s are part of the contract:

| testid | Element |
|---|---|
| `countdown-digits` | the large remaining-time text |
| `parse-preview` | live preview under the command bar |
| `recent-card` | each recents card (ordered, newest first) |
| `status-offline` | offline chip |
| `status-storage` | "Not saving" chip |
| `times-up` | time's-up alertdialog |
