---
name: b7-editable-presets-review
description: B7 72f1d97 chronograph.presets PASS WITH NOTES; decodeSavedList shared with pins, frozen DEFAULT_PRESETS, no live-region requirement for preset edits
metadata:
  type: project
---

B7 (feat/b7-editable-presets, 72f1d97 vs 56c70a6, reviewed 2026-12-14): PASS WITH NOTES, Info only. pins guard was generalised to `decodeSavedList(value, max)` in src/storage/keys.ts (reuses decodeSavedItem, cap before loop, first-survives dedupe); presetsKey fallback is the frozen DEFAULT_PRESETS and the store uses `items === DEFAULT_PRESETS` for isDefault. ErrorBoundary forceRemove(presetsKey). Editor (src/components/SettingsDialog/PresetsEditor.tsx) uses parseDuration + PARSE_MESSAGES, text only; XSS label tests in Recents and PresetsEditor tests. contracts/docs diff empty; team scan 5 ran, 0 failed; 419 targeted tests pass.

Design check: chronograph.md 2.1 LiveAnnouncer list has no preset announcements and 3.4a specifies focus moves only, so "no live region" is conformant, not a deviation.

Info notes: (1) storage.write is a silent no-op when a newer version owns the key, but presetsStore.commit adopts anyway: in-memory chips change until reload (same pattern as pins; stored data safe). (2) editingId is not cleared when the edited preset vanishes; if a fixed default id comes back (another tab restores defaults) the edit row reopens with the stale value, unfocused. UX only.

**How to apply:** future SavedTimer-list keys should reuse decodeSavedList; for store commit paths, ask whether a gated write should skip adopt. See [[b4-pinned-timers-review]], [[scanner-quirks]].
