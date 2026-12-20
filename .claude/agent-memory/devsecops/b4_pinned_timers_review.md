---
name: b4-pinned-timers-review
description: B4 582abb4 chronograph.pins PASS WITH NOTES; pins guard reuses recents helpers, write-order check, hidden-dupe cleanup only on recordStart (Info)
metadata:
  type: project
---

B4 (feat/b4-pinned-timers, 582abb4 vs eee286a, reviewed 2026-12-14): PASS WITH NOTES, Info only. `decodePins` (src/storage/keys.ts) reuses exactRecord/isNullableLabel/intIn/UUID from recents, cap checked before the loop, fresh objects, first-survives dedupe. Store write order (pinsFirst only for pin) matches contracts/modules.md. Reset = ErrorBoundary forceRemove(pinsKey); no other reset path exists. Contracts/docs diff empty; team scan clean (5 ran, 0 failed).

Info notes: (1) hidden older-tab duplicates in chronograph.recents are purged only by recordStart (next start), not by delete/pin writes; ADR 0009 wording ("next time it writes recents") is broader than modules.md, which the code matches. (2) pins guard unit tests lack control-char, over-length and non-integer duration cases; covered via shared helpers' recents tests.

**How to apply:** for B7 presetsKey (same SavedTimerV1 guard), check it reuses decodeSavedItem rather than a copy, and that DEFAULT_PRESETS fallback is frozen. See [[b22-clear-label-review]], [[scanner-quirks]].
