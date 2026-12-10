# Contract changelog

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
