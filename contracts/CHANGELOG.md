# Contract changelog

## 2.0.0 (2026-12-20)
Backlog B16, "Several timers at once" (design 3.17, 5, 8 T23; ADR 0012; Q63, Q64). **Major: breaking for TypeScript
callers inside the app, additive for stored data.** Every caller is updated in the same task (B16d). Nothing outside the
repository uses this contract. assets.schema.json changes its version only. CSP unchanged.
- storage.schema.json: new key `chronograph.timers` v1 (`TimersV1`, `TimerItemV1`; 1 to 4 items). No existing shape
  changes. `chronograph.active` v1 is now import-only: read, moved into the new key, removed, never written.
- `src/domain/timerSet.ts` (new, pure): `MAX_TIMERS`, `ActiveTimer`, `TimerSet`, `MissedEntry`, `addTimer`,
  `updateTimer`, `tickTimers`, `restoreTimers`, `mergeTimers`, `legacyTimerId`, `nextDeadline`, `leadTimer`,
  `ringingTimers`, `timerNames`. `timerMachine.ts` gains only the type `ActiveTimerState`; `timerReducer` is unchanged.
- `AppStorage.ownedByNewer`; `timersKey`; `PersistedKey['key']` gains `'chronograph.timers'`.
- **Breaking:** `TimerView` is one timer (gains `id`, loses `missed`, never idle). New `TimersSnapshot`
  (`timers`, `missed`, `refusedStarts`, `lastDropAtMs`, `newerVersionOwnsTimers`). `TimerActions` methods take a timer
  id; `start` returns `StartResult`; new `stopRinging`. `createTimerController` takes `newId` and `onRingingChange`
  (replacing `onRingStart` and `onRingStop`), called with `RingingTimer` (`{ id, timer }`) items. `useTimer` is replaced
  by `useTimers`.
- **Breaking:** `Alarm.ring` and `silence` are replaced by `Alarm.update(ringing: RingingTimer[])`.
- Devsecops design review (PASS WITH NOTES, 2026-12-20), folded in before B16a: a `timersKey` storage event is a signal
  to re-read, never adopted as delivered; the start guard checks every id started in the last 2 s on every read and
  re-adds its current state; `restoreTimers` takes `heldIds` (no missed note for a timer this tab holds); `legacyTimerId`
  folds duration and label in; import only when `ownedByNewer` is false; ids lower-cased by the guard; the Esc grace
  restarts whenever the timer count drops, adoption included (`lastStopAtMs` became `lastDropAtMs`); notifications
  follow joins and departures; `capacity: 1` builds show and ring every held timer.
- Devsecops re-review follow-up (Low, 2026-12-20), still 2.0.0 (unreleased): a stop, Stop all or `capacity: 1` replace
  removes the id from the start guard's recent starts; the guard re-adds only ids this tab still holds in memory, in
  their current state, and checks "still held" before "room"; a refusal counts once per id, which then leaves the list.
- `useRecents().restart` returns `StartResult | null`. A refused or repeated start is not recorded in recents.
- `shortcutTimer`, `ESC_STOP_GRACE_MS`. `resolveShortcut`, `ShortcutContext` and `ShortcutAction` keep their shapes;
  `ctx.status` is now the status of the timer the key would act on.
- `startTabIndicator` follows `leadTimer`; `tabIndicatorFor` is unchanged.
- DOM hooks: `data-timer-id`, `timers-heading`, `times-up-row`, `toast-timers-full`. `countdown-digits` and
  `paused-badge` can now occur once per timer.
- If the user drops B16, this version is withdrawn before B16a lands and 1.21.0 stays current.

## 1.21.0 (2026-12-17)
B6 follow-up (user 2026-12-17): the tab icon follows the progress-bar direction (B20). Minor: the only callers of the
changed functions are `createBrowserServices` and the tests, updated together. No storage, setting or CSP change.
- `tabIndicatorFor` takes `direction: ProgressDirection`: 'drain' shows eighths left (as 1.20.0), 'fill' shows eighths
  elapsed (`8 - left`). `TabIconStep` gains 0.
- `startTabIndicator` takes `settings` and re-applies when `progressDirection` changes.
- One new favicon-purpose icon, `favicon-progress-0.svg` (a start dot at 12 o'clock), within the 1.20.0 `maxItems` 16.

## 1.20.0 (2026-12-17)
Backlog B6, "Favicon and app-badge progress" (design 3.16, 8 T22; ADR 0011; Q62). Minor and additive, not breaking.
Static bundled SVG icons, no CSP change (user decision 2026-12-17). storage.schema.json changes its version only: no
key, no setting, no migration. `AppServices`, `TimerController`, the fake services and every component are unchanged.
- `src/alerts/tabIndicator.ts`: `TabIconStep`, `TabIcon`, `TabBadge`, `TabIndicator`, `TAB_INDICATOR_INTERVAL_MS`,
  `tabIndicatorFor` (pure: eighths left, rounded up, clamped 1..8; minutes left rounded up; alert and flag while
  ringing), `tabIconFile`, `TabIndicatorPort`, `createTabIndicatorPort` (swaps the `link[rel="icon"]` href;
  feature-detected Badging API; never throws or rejects), `startTabIndicator`.
- `createBrowserServices` doc: starts the tab indicator once.
- assets.schema.json: `icons` `maxItems` 8 -> 16 (nine new favicon-purpose SVGs). Looser, so every valid 1.19.0
  manifest stays valid.

## 1.19.0 (2026-12-15)
Backlog B26, "Keep the screen awake while focus view is on" (design 3.15, 2.3, 8 T20, 8.1; Q54-Q56). Minor and
additive. No persisted shape changes: both schemas change their version only. No setting, no key, no v2, no migration.
`FocusViewStore`, `AppServices`, `ShortcutContext`, `ShortcutAction`, `TimerEvent` and `TimerActions` are unchanged, so
no existing caller or fake needs an edit.
- `src/platform/wakeLock.ts`: `WakeLockPort` (`available`, `isHeld`, `acquire`, `release`), `createWakeLockPort`
  (feature-detected `navigator.wakeLock`, `'screen'` only; never throws, rejects or logs; one request at a time).
- `src/focus/keepAwake.ts`: `startKeepAwake` (acquire when focus view turns on, inside the same notification and so
  before the fullscreen request; release when it turns off; re-acquire on wake while on and visible).
- `createBrowserServices` doc: starts keep-awake once with `createWakeLockPort(win.navigator)` and its `visibility`.
- If the user answers Q54 "only while a timer runs or rings", `startKeepAwake` gains a `timer` dependency and the
  rule; the port is unchanged. If the user drops B26, this version is withdrawn before B26a lands and 1.18.0 stays
  current.

## 1.18.0 (2026-12-15)
Backlog B9, "Focus view" (design 2, 2.1, 2.2, 2.3, 3.14, 7, 8 T19, 8.1; Q49-Q53). Minor and additive. No persisted
shape changes: both schemas change their version only. Focus view lives in memory per tab and is never stored (a
reload starts in the normal view), so no key, no v2, no migration. `TimerEvent` and `TimerActions` are unchanged.
Callers that build a `ShortcutContext` or an `AppServices` (useGlobalShortcuts, the fake services, tests) add one field,
as in 1.15.0 and 1.13.0.
- `src/platform/fullscreen.ts`: `FullscreenPort`, `createFullscreenPort` (unprefixed Fullscreen API only; never
  throws or rejects).
- `src/focus/focusViewStore.ts`: `FocusViewSnapshot`, `FocusViewStore` (`enter`, `leave`, `keysInFocusView`),
  `createFocusViewStore`, `FOCUS_VIEW_ESC_GRACE_MS`. `src/focus/useFocusView.ts`: `useFocusView`.
- `AppServices.focusView`.
- `ShortcutContext.focusView`; `ShortcutAction` gains `toggleFocusView` (Alt+Shift+F) and `leaveFocusView` (Esc in
  focus view). `resolveShortcut`: Esc never stops in focus view; Esc with `repeat` is now always null (it used to stop
  on a repeat too; the first press still stops, so only holding Esc changes); `/` and printable keys are null in focus
  view.
- `App` doc: focus view's hidden regions, announcements ("Focus view on", "Focus view off") and focus moves.
- DOM hooks: `focus-view-enter`, `focus-view-leave`, `app-shell` (with `data-focus-view`).
- If the user answers Q50 "stay in focus view when fullscreen ends", the grace period and `keysInFocusView` stay, and
  only the store's change handler drops the "turn off" step. If the user drops B9, this version is withdrawn before
  B9a lands and 1.17.0 stays current.

## 1.17.0 (2026-12-15)
Backlog B12, "Clear all recents" (design 2, 2.1, 2.2, 2.3, 3.4, 3.4c, 4, 5, T2, T11; Q44-Q48). Minor and additive. No
persisted shape changes: both schemas change their version only. Clearing removes `chronograph.recents` through
`AppStorage.remove` (lazy gate kept), which every version already reads as `[]`; `chronograph.pins` and every other key
are untouched. No new key, no v2, no migration. Older app versions in other tabs adopt the removal event and show no
recents (from 1.13.0 they still show the pins). `TimerEvent` and `TimerActions` are unchanged: clearing never touches
the running timer (Q48).
- `src/domain/recents.ts`: `clearRecents` (pins kept, Q44).
- `RecentsStore.clear` (removes the recents key, never writes) and `RecentsStore.canClear`.
- `createRecentsStore` deps gain an optional `visibility?: VisibilitySource`: on wake the store re-reads both keys and
  adopts what changed, never writing (Q47). Existing callers compile unchanged; `createBrowserServices` and the fake
  services pass theirs.
- `useRecents()` gains `canClear` and `clear()`, with the announcement "Recent timers cleared".
- `ShortcutContext.modalOpen`: comment only. The confirmation is a native modal `<dialog>`, so the existing
  `dialog[open]` check already turns every shortcut off while it is open.
- If the user answers Q44 "pins too", `clearRecents` also empties `pinned` and `clear` also removes `chronograph.pins`
  (recents first) before B12a lands. If Q47 is answered no, `visibility` is removed from `createRecentsStore`. If the
  user drops B12, this version is withdrawn before B12a lands and 1.16.0 stays current.

## 1.16.0 (2026-12-14)
Backlog B10, "Rename a recent timer" (design 2, 2.1, 3.4, 3.4b, 5, T2, T3, T11; Q40-Q43). Minor and additive. No
persisted shape changes: both schemas change their version only. A rename rewrites `label` on an existing item of
`chronograph.recents` or `chronograph.pins`, which the v1 guards already accept, keeps `lastUsedAtMs` and order, and
merges duplicates exactly as the guards' dedupe would, so no new key, no v2 and no migration. Older app versions in
other tabs read the result as before. `TimerEvent` and `TimerActions` are unchanged: renaming a card never renames the
running timer (Q42).
- `src/domain/duration.ts`: `LabelError`, `LabelCheck`, `checkLabel` (the command bar's label rules for a name typed
  alone).
- `src/domain/recents.ts`: `renameTimer` (rename in place; a collision merges, keeping the newer recent, the pin, or
  the earlier pin).
- `RecentsStore.rename` (writes recents, then pins). `useRecents().rename` and `RenameResult`, with the announcements
  "Renamed to <name>" and "Merged with <name>".
- `ShortcutContext.modalOpen`: comment only. The Rename timer dialog is a native modal `<dialog>`, so the existing
  `dialog[open]` check already turns every shortcut off while it is open.
- If the user drops B10, this version is withdrawn before B10a lands and 1.15.0 stays current.

## 1.15.0 (2026-12-14)
Backlog B8, "A second restart shortcut that works on Linux" (design 2.1, 2.3, 2.3.1, T11, T18; resolves Q7, with
Q36-Q39). Minor. No persisted shape changes: both schemas change their version only. `ShortcutAction` is unchanged.
Callers that build a `ShortcutContext` or a `DeviceTraits` (useGlobalShortcuts, the fake services, tests) add one field.
- `ShortcutContext.altDigits`. `resolveShortcut` now documents Alt+Shift+digit as a binding on every platform. It
  already matched, because the Alt row never read `shiftKey`. Plain Alt+digit restarts only when `altDigits` is true;
  otherwise it returns null, so the key isn't prevented.
- New pure `restartKeyShortcuts(index, altDigits)` for the Restart buttons' `aria-keyshortcuts`.
- `DeviceTraits.altDigitsTaken` (user agent has `X11`, `Linux` or `CrOS`), read once in memory like the other traits.
- DOM hook: `keyboard-shortcuts` (the Settings list).
- If the user answers Q36 "keep Alt+1-0 everywhere", `altDigits` and `altDigitsTaken` are removed from this version
  before B8a lands, and `restartKeyShortcuts` takes `index` only and returns `Alt+Shift+N Alt+N`.

## 1.14.0 (2026-12-14)
Backlog B25, "Claim iOS media playback only while a sound plays", and B24, "Warn when something could stop the alarm
sound" (ADR 0010; design 2, 2.1, 3.6, 3.13, 8 T11, T17, T18). Minor. No persisted shape changes, and both schemas
change their version only: no new key, because a dismissed notice lasts for the page load only (Q31). Existing
`AudioService` callers are unchanged. Implementers (fakes) add one method and `AppServices` gains one field, as
`presets` did in 1.13.0.
- **B25.** New `AudioSessionPort` (`claim`, `release`) and `AudioSessionPolicy` (`'on-sound' | 'while-armed'`), with the
  claim rules on `AudioSessionPolicy`. `createAudioService` deps gain `session?` and `sessionPolicy?` (default
  `'on-sound'`). Together they replace `prepareSession`, which PR #36 added to the deps without a contract entry; it
  is removed. `AudioService.setArmed(armed)`. New export `AUDIO_SESSION_POLICY` in `createBrowserServices.ts`, with how
  the root feeds `setArmed` from the timer. `createBrowserServices` takes an optional second argument,
  `{ sessionPolicy }`, for tests; `main.tsx` keeps calling it with `window` only. `unlock()`, `preview()` and `startLoop()` keep their signatures and
  documented behaviour; only the session calls around them move.
- **B24.** New pure modules: `src/platform/device.ts` (`DeviceTraits`, `detectDevice`) and `src/audio/soundCheck.ts`
  (`SoundCheckId`, `SoundCheckKind`, `SoundCheckItem`, `SoundCheckInput`, `soundCheck`, `SOUND_CHECK_DELAY_MS`).
  `AppServices.device`.
- DOM hooks: `sound-check-notice` and `settings-sound-check`, whose items carry `data-check`.
- If the user drops B24, its modules, `AppServices.device` and the two hooks are removed from this version before
  B24a lands. B25 is unaffected. If the user drops B25, the session types, `setArmed` and `AUDIO_SESSION_POLICY` are
  removed instead, and `prepareSession` stays as it is, uncontracted.

## 1.13.0 (2026-12-13)
Backlog B4, "Pin recent timers so they never drop off", and B7, "Editable preset chips" (ADR 0009; design 2.1, 2.2,
3.4, 3.4a, 3.11, 5, T2, T11). Minor. B4 adds one persisted key, one constant, four types and five pure functions,
along with two store methods and one hook method. B7 is listed below. `chronograph.settings`, `.display`, `.recents` and `.active` are unchanged (all still v1, no migration), so
older app versions in other tabs read every existing key exactly as before. `assets.schema.json`: version only.
- New persisted key `chronograph.pins` v1 (`PinsV1`, `SavedTimerV1` in `storage.schema.json`):
  `{ version: 1, items: [{ id, label, durationSeconds }] }`, at most 10, in display order. Pinning moves a timer out of
  `chronograph.recents` into this key, so older versions never see a pin and their 10-item cap can't drop one. It is a
  new key, not a `pinned` field or a recents v2: the shipped recents guard rejects unknown properties (the old tab would
  then overwrite the list), and a v2 would leave old tabs with an empty list (ADR 0009).
- `PersistedKey['key']` gains `'chronograph.pins'`; new `pinsKey: PersistedKey<readonly SavedTimer[]>`. ErrorBoundary
  "Reset saved data" force-removes five keys.
- `src/domain/recents.ts`: `MAX_PINNED`, `SavedTimer`, `RecentCard`, `RecentsLists`, `visibleCards`, `recordStart`,
  `pinTimer`, `unpinTimer`, `deleteTimer`. `addRecent` and `removeRecent` are unchanged.
- `RecentsStore` gains `pin` and `unpin`. `add` and `remove` follow the new pure rules. `getSnapshot` and
  `useRecents().items` return `RecentCard` (`{ id, label, durationSeconds, pinned }`) instead of `RecentTimer`. This
  narrows one in-app type: no app code reads `lastUsedAtMs` from them, and no persisted shape changes.
  `useRecents()` gains `togglePin`.
- DOM hook: `recent-card` carries `data-pinned`.
- **B7, "Editable preset chips"** (design 2.1, 3.4a), in the same version. Its storage change is shared with B4 (one
  `SavedTimerV1` item, sibling keys, one bump):
  - New persisted key `chronograph.presets` v1 (`PresetsV1`): `{ version: 1, items: SavedTimerV1[] }`, 0 to 8 items.
    Absent or invalid, it reads as the built-in 1, 3, 5, 10 and 25 min. Older versions never see it and keep showing
    the built-in chips.
  - `PersistedKey['key']` gains `'chronograph.presets'`; new `presetsKey`. "Reset saved data" force-removes six keys
    when both are agreed.
  - New pure module `src/domain/presets.ts` (`MAX_PRESETS`, `DEFAULT_PRESETS`, `PresetError`, `addPreset`,
    `editPreset`, `removePreset`, `presetText`), new `PresetsStore`/`createPresetsStore`/`usePresets`, and
    `AppServices.presets`.
- B4 and B7 can each be agreed or dropped. A dropped feature's key, types and functions are removed from this version
  before its storage task (B4b or B7a, design 11) lands; the other key is unaffected.

## 1.12.0 (2026-12-13)
Backlog B20, "Progress bar counts up or down", and B18, "Rotate backgrounds automatically" (ADR 0007, ADR 0008; design
2.1, 3.5, 3.11, 5, 7, T2). Minor and non-breaking. Types, constants, one pure module and one persisted key are added.
No signature is removed. The value type of `settingsKey` is renamed to `StoredSettings`, with the same five fields.
`chronograph.settings`, `.recents` and `.active` are unchanged (all still v1, no migration), so older app versions in
other tabs read every existing key exactly as before. `assets.schema.json`: version only.
- New persisted key `chronograph.display` v1 (`DisplayV1`, `BackgroundRotationV1` in `storage.schema.json`):
  `{ version: 1, progressDirection: 'fill' | 'drain', rotation: null | { intervalMinutes: 5 | 15 | 60, anchorAtMs,
  startBackgroundId } }`. It is a new key, not a field in `chronograph.settings`, because the shipped settings guard rejects any
  unknown property. An older tab would then fall back to default settings and could overwrite the user's real ones
  (ADR 0007). Older versions never read, write or remove the new key.
- `PersistedKey['key']` gains `'chronograph.display'`; new `displayKey: PersistedKey<DisplayPrefs>` in `keys.ts`.
  ErrorBoundary "Reset saved data" force-removes four keys.
- `Settings` = `StoredSettings` + `DisplayPrefs` (`progressDirection`, `rotation`); `DEFAULT_SETTINGS` adds `'fill'`
  and `null`. `SettingsStore` reads and follows both keys; `update` validates the new fields and writes each key the
  patch names, `chronograph.settings` first.
- New types `ProgressDirection`, `RotationIntervalMinutes`, `BackgroundRotation`, `DisplayPrefs`, `StoredSettings`.
- New pure module `src/settings/backgroundRotation.ts`: `ROTATION_INTERVALS_MINUTES`,
  `DEFAULT_ROTATION_INTERVAL_MINUTES`, `rotationPhotoIds`, `shownBackgroundId`, `msUntilNextRotation`, `startRotation`.
- If the user drops B18 or B20 before the build, that feature's field and its types are removed from this version
  before BDa lands (design 11). The key stays v1 either way.

## 1.11.0 (2026-12-13)
Backlog B22, "Clear a timer's label, keep its time" (design 2.1, 3.2, 3.3, 3.4, 5). Minor and non-breaking: one
`TimerEvent` variant, one pure function and one action added; no signature removed or changed; no persisted shape
changed (`chronograph.active` stays v1, no migration). `storage.schema.json`: version and a description on
`TimerSpec.label` only; `assets.schema.json`: version only.
- `timerMachine.ts`: `TimerEvent` gains `{ type: 'clearLabel' }`. For a running or paused timer with a label it returns a
  new state with `timer.label` null and everything else unchanged (duration, time left, segment, status). Idle, ringing
  and unlabelled timers: the same object.
- New pure `canClearLabel(state)` (running or paused, label not null) for the CountdownBlock's "Clear label" button.
- `TimerActions.clearLabel(): boolean` (so `TimerController` too): true when the state changed; `useTimerActions`
  announces "Label cleared" only then. Recents are never added, edited or removed.
- A cleared label is stored as `label: null`, which the v1 guard already accepts, so older app versions in other tabs
  read it unchanged (they show the unnamed timer).

## 1.10.0 (2026-12-13)
Backlog B1, "Adjust a running timer" (ADR 0006, design 2.1, 3.2, 3.3). Minor and non-breaking: one `TimerEvent` variant,
three constants, one pure function and one action added; no signature removed or changed; no persisted shape changed
(`chronograph.active` stays v1, no migration). `storage.schema.json`: version and the `SegmentMs` description only;
`assets.schema.json`: version only.
- `timerMachine.ts`: `TimerEvent` gains `{ type: 'adjust', deltaMs, now }` for running and paused timers. It changes the
  time left and `segmentMs` by the same amount, so elapsed time is kept and progress stays in 0..1 (the bar moves back on
  +1 min and forward on −1 min). Clamps: never below `MIN_ADJUSTED_REMAINING_MS` (1 s) remaining, never a segment above
  `MAX_SEGMENT_MS` (24 h). No-op when idle, ringing or already ended. `addMinute` is unchanged (ringing only).
- New `ADJUST_STEP_MS`, `MAX_SEGMENT_MS`, `MIN_ADJUSTED_REMAINING_MS` and pure `canAdjust(state, remainingMs, deltaMs)`
  for the buttons' enabled state ("−1 min" disabled at 60 s or less).
- `TimerActions.adjust(deltaMs): boolean` (so `TimerController` too): true when the state changed; `useTimerActions`
  announces "Added 1 minute" / "Removed 1 minute" only then. Recents are never touched.
- Meaning of the stored `segmentMs` widens from "full duration, or 60000 after +1 min" to "length of the current segment,
  including adjustments". Every value the new code writes already passed the v1 guard (integer 1000..86400000,
  `remainingMs <= segmentMs`), so older app versions read it unchanged.

## 1.9.1 (2026-12-11)
From the F20b devsecops review (two Lows). Patch, non-breaking, documentation only: no signature, type, testid or
persisted shape changed; no app code changes (the merged `src/main.tsx` already does what the text now says). Both
schema files: version number only.
- `src/main.tsx` composition: the `FramedNotice` href is `new URL(import.meta.env.BASE_URL, window.location.origin).href`
  (was documented as `window.location.href`, which in a frame is the framer's URL and would carry its query and fragment
  into the new tab). The origin comes from `location.origin`, never `window.origin` or `self.origin`, which are `"null"`
  in a sandboxed frame with an opaque origin. Design 3.12.
- Not contract changes, recorded for context: build base `/` (`CHRONOGRAPH_BASE=/`) is allowed only on a dedicated
  origin (a custom domain on Chronograph's own repository), never on the account's user site, where a root-scope SW
  would serve Chronograph's `index.html` for sibling project-site paths (design 6.1, T16; ADR 0005 amended). Enforced by
  a new `.github/scripts/check-base.sh` step in D7; D2 is unchanged apart from a note that it can't check this.

## 1.9.0 (2026-12-11)
User decision Q2 (2026-12-11): hosting on GitHub Pages (ADR 0005). Pages can't send `frame-ancestors` or
`X-Frame-Options`, so the app guards against framing itself (T8, ASVS 14.4.7). Minor and non-breaking: one pure
function, one component and one testid added; no signature removed or changed; no persisted shape changed (both schema
files: version number only).
- New `isFramed(win)` in `src/app/frameGuard.ts` and `FramedNotice({ href })` in
  `src/components/FramedNotice/FramedNotice.tsx` ("Component seams"). Task F20b.
- Composition in `src/main.tsx`: after `initTheme`, a framed document renders only `FramedNotice` (no services, no SW
  registration); the unframed composition is unchanged.
- New stable e2e hook `framed-notice`.
- Not contract changes, recorded for context: the build-time base (`CHRONOGRAPH_BASE`, default `/chronograph/`), the
  manifest `id`/`start_url`/`scope`, the SW scope and the referrer meta are build configuration (design 6.1, 8; F20
  rules P1-P7). The CSP string is unchanged. Storage keys are unchanged; on a github.io project site the origin is shared
  with the account's other Pages sites (design T16), which the existing guards already treat as untrusted input.

## 1.8.0 (2026-12-11)
From the F19 devsecops review (T15, availability of the alarm). Minor and non-breaking: no signature removed or changed;
doc comments state guarantees and one documented behaviour changes; one section added. Both schema files: version
number only.
- `AudioStatus`: transitions are one-way, `locked` -> `ready` | `unsupported`, both terminal. `AudioService.unlock()`:
  safe to call on every gesture, repeated and overlapping calls allowed, a call without activation leaves `locked`,
  callers must not de-duplicate in-flight calls. Both describe what `src/audio/audioService.ts` already does: no audio
  code change. App relies on them for the new unlock-listener rule (design 3.6): `pointerup`, `click`, `keydown`,
  capture, on `document`, kept until the status leaves `locked`, removed on unmount (was: one-time `pointerdown`/`keydown`,
  which left phones silent because touch `pointerdown` grants no user activation).
- `usePwaStatus` (same signature): `update()` reloads only the calling tab, through `onNeedReload` (the plugin's
  default reloads every tab that saw the waiting worker). `registerType` stays `'prompt'` (ADR 0004). Task F20.
- New "Component seams" section: `PwaStatus`, `OFFLINE_READY_MS`, `Toasts({ pwa })`, `ErrorBoundary({ children,
  storage, reload })`, `App({ usePwa })` and the `main.tsx` composition order, as defined on the F19 branch (F19
  reported them as a gap). `Toasts` behaviour change: the update toast shows only while the timer is idle (was: hidden
  only while ringing), so an update reload can't relock audio under a running or paused timer (design 2.1).

## 1.7.0 (2026-12-11)
User decision Q12 (2026-12-11): a ring that starts late because the device slept or the tab was throttled also shows
"Ended at HH:MM", like a boot restore. Minor: one constant, one type, one pure function and one `TimerView` field added;
no signature removed or changed; no persisted shape changed (`storage.schema.json`: version and a `RingingState`
description only; `assets.schema.json`: version only).
- `timerMachine.ts`: new `LATE_RING_THRESHOLD_MS = 60_000`, `LateRing { endedAtMs, ringStartedAtMs }` and pure
  `lateRingAt(state, now)`: late when the state is ringing and `now - endedAtMs > 60_000` (strictly). One rule for live
  rings (deadline, display or wake tick), boot restores and rings adopted from another tab.
- `TimerView.lateRing: LateRing | null`: set by `createTimerController` in the same commit as the ringing state; kept
  when the state changes from ringing to ringing with the same `endedAtMs` (the same ring continuing); null when not
  ringing. Derived per tab, not persisted, so two tabs showing one ring can differ (each tells its own user when it rang).
- Replaces the 1.6.0 decision "no `restored` flag, TimesUpAlert infers a restore on its first render". TimesUpAlert
  shows "Ended at" exactly when `lateRing` is non-null. Behaviour change for boot restores: a reload less than or exactly
  60 s after the end (or less than 60 s into a ring) no longer shows "Ended at"; a live ring more than 60 s late now
  does (design 2.1, 3.3; tasks F9c, F18b; F19's check updated).
- Unchanged: `restoreTimer`, `RESTORE_RING_WINDOW_MS`, the rebase (T2), `onRingStart`/`onRingStop` and the audio
  fallback (T14).

## 1.6.0 (2026-12-11)
From the wave-5 UI builders (F13, F14, F16). Minor: one module added to the public surface, one documented decision. No
signature removed or changed, no persisted shape changed (both schema files: version number only).
- `modules.md`: new `src/theme/breakpoints.ts` with `BREAKPOINTS_PX` (640, 1024), `MEDIA` (five exact query strings:
  `phone`, `tablet`, `desktop`, `tabletUp`, `belowDesktop`), `Layout` and `useLayout()`. It is the only place a
  breakpoint or a width media query may be written in TypeScript. CSS custom properties don't work in `@media`
  conditions, so CSS copies a `MEDIA` string verbatim and the tokens-usage test accepts a length inside an `@media`
  prelude only when the prelude equals a `MEDIA` value. Building a query any other way (template splitting such as
  `` `(max-width: ${639.98}${'px'})` ``, concatenation, `matchMedia` outside the allowed files) fails the test or, where
  the scanner can't see it, review (design 7.1).
- `modules.md` `TimerView`: no `restored` flag (decision). A state already `ringing` on TimesUpAlert's first render is a
  boot restore, because `restoreTimer` runs before the first render; this requires App to mount TimesUpAlert for the
  page's lifetime (F19). Late rings after sleep don't count as restored (design 2.1, Q12). (Superseded in 1.7.0 by
  `TimerView.lateRing`.)
- Not a wire change, recorded for builders: design section 7 tokens. `--color-divider` (`#D5D9CF` / `#2E352B`) is added
  to `tokens.css` and `--color-border` gets its 1.1.0 values (`#7A8270` / `#6E7866`); main still had the 1.0.0 border
  values and no divider, and the contrast test didn't check border (task F10c).

## 1.5.0 (2026-12-10)
From the F9 and F6b devsecops reviews. Minor: one constant added, two behavioural guarantees, and an asset-schema
narrowing whose only producer (this repo's synth-only `manifest.json`, no `sourceUrl` on any sound) still validates. No
signature removed, no persisted shape changed. Test fixtures with third-party file sounds are updated in F6h.
- `timerMachine.ts`: new `CLOCK_SKEW_TOLERANCE_MS = 1_000`. A running timer with
  `endsAtMs - now > segmentMs + CLOCK_SKEW_TOLERANCE_MS` (wall clock set back, or a value edited in devtools, by an
  extension or another tab) is **rebased**, not rejected: `endsAtMs = now + segmentMs`, same timer and `segmentMs`.
  `restoreTimer` applies it at boot and on adoption from another tab; `timerReducer` applies it on `tick` (display,
  deadline and wake ticks), so an in-memory timer recovers from a clock change too. Paused and ringing unchanged
  (design 3.2, 3.3, T2; ASVS 5.1.4). `activeKey.decode` stays clock-free.
- `createTimerController`: documented that it never arms a deadline beyond `segmentMs + CLOCK_SKEW_TOLERANCE_MS`; a
  rebase at boot or from a tick is persisted, an adopted one is not written back (no echo loop).
- `storage.schema.json`: `RunningState` and `PausedState` descriptions state the clock bound and where it is applied.
- `assets.schema.json`: new `SoundOrigin` `$def` in the `allOf` of `FileSound` and `SynthSound`: `origin` must be
  `original` and `sourceUrl` is not allowed. No sound host is approved, so a third-party file sound now fails the schema
  itself; asset rule 8 (shipped sounds synth only) stays as well (design section 9).
- `synthRecipes` bounds: frequency in (0, 20 000] Hz, each tone's peak in (0, 1], summed envelope at most 1 (tested in
  `src/audio/synth.test.ts`, F7c).

## 1.4.0 (2026-12-10)
User decision: bundled sounds are synth only, no third-party sound files (the planned CC0 pack host blocks automated
downloads, and the user chose synth-only over downloading packs by hand). No module signature, export or persisted shape
changes. Minor, not major: the asset schema narrows (two hosts removed), but its only producer is this repo's
`manifest.json`, which has no entry on either host, so nothing shipped stops validating. Test fixtures that used the
removed host are updated in F6b.
- `assets.schema.json` `ThirdPartySourceUrl`: `kenney.nl` and `freesound.org` removed from the approved hosts (they were
  there only for sounds). Wikimedia Commons, NASA, GitHub and Google Fonts stay.
- `assets.schema.json` `sounds`: description no longer asks for at least 1 file sound (it was never machine-checked);
  it states the shipped manifest is synth only, which the asset test now checks (design section 9 rule 8).
- `assets.schema.json` `FileSound`: **kept**, marked dormant. The audio service's file path and the 1.3.0 `startLoop`
  fallback are built and tested, `SoundAsset.source` keeps its `'file'` variant, and dropping the type would mean removing
  tested code and the fixtures that exercise asset rules 2-3 for sounds; keeping it is the smaller change. Its example
  is now an `origin: "original"` file with no third-party source. `Provenance.modifications` example no longer mentions
  sound transcoding.
- `modules.md`: `synthRecipes` lists its 7 keys (`chime`, `soft-bell`, `beeper`, `pulse`, plus new `arpeggio`,
  `wood-block`, `marimba`); `SoundAsset` and `fetchSound` note that the file path is dormant. Signatures unchanged.
- `storage.schema.json`: version number only.

## 1.3.0 (2026-12-10)
Compatible: no signature, export or persisted shape changes. Minor rather than patch because `AudioService.startLoop`
gains a behavioural guarantee (fallback sound). From the wave-2 builder and devsecops notes:
- `AudioService.startLoop`: when the sound id is unknown or its file fails to fetch or decode, loops
  `manifest.defaults.soundId` (always synth) at the same volume instead of staying silent; only if the request is still
  current; failed loads aren't cached; never rejects. `preview` explicitly has no fallback (design 3.6, T14).
- `recentsKey.decode` (confirms Builder A, F3b): `lastUsedAtMs` must be non-increasing (ties allowed), otherwise the whole
  key falls back to `[]`; then items repeating an earlier `id` or merge key are dropped, keeping the first (newest; lower
  index on a tie). `storage.schema.json` `RecentsV1` description states the same order.
- `activeKey.encode` (confirms Builder A, F3b): throws a `TypeError` for idle; idle is persisted only by `remove`.
  `AppStorage.write` drops encode errors (unchanged from 1.2.0), so callers must never `write(activeKey, idle)`.
  `ActiveTimerV1` description updated.
- `assets.schema.json` `Font`: OFL-1.1 for fonts is approved (user, 2026-12-10, Q3), no longer "pending".

## 1.2.0 (2026-12-10)
Compatible: one constant, one function and one `AppStorage` method added; no signature removed or narrowed; no persisted
shape changes (schema descriptions and versions only). From the wave-1 devsecops review notes:
- `duration.ts`: `normaliseLabel` also strips `\p{Cf}` (bidi and other format characters), keeping U+200D between two
  non-space characters and well-formed emoji tag sequences; ordered steps and idempotence specified (ASVS 5.2.2).
- `duration.ts`: new `MAX_INPUT_CODE_UNITS = 160`. `parseDuration` returns `input-too-long` for `input.length > 160`
  before any regex or code-point scan; the 80-code-point rule is unchanged. The command bar's `maxLength` becomes 160
  (was 80), a typing aid only (design 3.1 has the 80/81 boundary).
- `duration.ts`: `formatDuration` gives `"0 s"` and `formatClock` gives `"0:00"` for NaN, +/-Infinity and negatives.
- `duration.ts`: new `toDisplayLabel(raw)` (bounded, stripped, capped at 40 code points with an ellipsis). `Notifier.show`
  and `TitleFlasher.start` pass labels through it; callers putting a label into `setBase` use it.
- `AppStorage`: new `forceRemove<T>(key)` that ignores the version gate, for "Reset saved data" only (ADR 0003 amended).
  The newer-version gate on `write`/`remove` now checks the stored value at call time (lazy) instead of a flag set by
  earlier reads. Encode/stringify errors drop the write (no memory mode). Throwing listeners are isolated. On the switch
  to memory mode the last-known values are kept (1.1.0 started from empty). Storage events also update memory in memory mode.
- `StorageEventSource`: ignores events whose `storageArea` is not `localStorage`; delivers nothing if `localStorage` throws.
- `initTheme`: ignores a stored string over 65 536 chars.
- `storage.schema.json` `Label`: description lists the `\p{Cf}` rule and the guard-only `normaliseLabel(label) === label` rule.
- `assets.schema.json`: ids are unique across the whole manifest (checked by the asset test).

## 1.1.0 (2026-12-10)
Compatible. No persisted shape changes; schema files carry the new version only (storage description now also says
"never remove newer versions"). Findings from wave-1 builders (F1, F3, F8, F10, F11):
- `modules.md` `AppStorage.remove` is now generic: `remove<T>(key: PersistedKey<T>): void`. `PersistedKey<T>` is invariant
  (`encode` is a function-typed property), so the 1.0.0 `remove(key: PersistedKey<unknown>)` rejected every typed key
  (TS2345). Every call site that compiled before still compiles. No other signature takes `PersistedKey<unknown>`.
- `modules.md` `AppStorage` behaviour now specified (design doc 3.11): `remove` skips write-protected keys; protection
  lifts when a later decode finds the key absent or at a supported version; any backend failure (including read and
  remove) switches to memory mode; a null-key `storage` event (clear) delivers the fallback to every `onExternalChange`
  listener; values already in the backend are not copied to memory on the switch.
- `modules.md` `resolveShortcut`: Enter/Esc in the command bar return null (CommandBar handles them); null whenever a modal
  is open; Esc in a non-bar target while running/paused returns `stop`; Alt+digit on key repeat returns null.
- Design 3.1: a label/duration split is rejected when the label itself parses as a duration (`5 5m` is `no-duration`).
- `modules.md` `TitleFlasher`: alternates with the current base title (default `Chronograph`, changed by `setBase`), not
  a literal `Chronograph`; a null label shows `Time's up`; `setBase` while the alert title is showing applies at the next flip.
- `modules.md` adds `initTheme({ getItem, prefersDark, root }): ResolvedTheme` (a function, no import side effects);
  `main.tsx` calls it before `createRoot` (F19).
- Design section 7 (not a wire change): `--color-border` is the control boundary and must reach 3:1 on bg and surface
  (now `#7A8270` / `#6E7866`); the old values become `--color-divider` (decorative, no requirement).

## 1.0.0 (2026-12-10)
- Initial contract. There's no wire API, so there's no OpenAPI file.
- `storage.schema.json`: `chronograph.settings` v1, `chronograph.recents` v1, `chronograph.active` v1, `chronograph.probe`.
- `assets.schema.json`: asset manifest v1 (sounds, backgrounds, fonts, icons; licence and provenance fields).
- `modules.md`: public module and hook signatures, plus the e2e `data-testid`s.
