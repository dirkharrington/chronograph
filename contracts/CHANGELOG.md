# Contract changelog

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
