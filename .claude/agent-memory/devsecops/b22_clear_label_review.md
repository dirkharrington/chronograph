---
name: b22-clear-label-review
description: B22 2ebce01 clear-label PASS; reducer-only label null, storage guard accepts null, recents only in start(); review method for label-mutating events
metadata:
  type: project
---

B22 (feat/b22-clear-label, 2ebce01, reviewed 2026-12-13): PASS, no findings. `clearLabel` event in timerReducer (running/paused only, same-object no-op otherwise), `canClearLabel`, controller returns `state !== before`, useTimer announces "Label cleared". Label stays a JSX text child in `<h1>` and sr-only span; SVG is one static path, no href/url/style.

**Why:** the only security-relevant surfaces were HTML sinks for the label, the v1 storage guard (`isNullableLabel` in src/storage/keys.ts already accepts null) and recents (`recents.add` is called only from start() in useTimer.ts).

**How to apply:** for any future event that mutates timer fields, check (1) ringing returns the same object, (2) activeKey encode/decode round-trip test exists, (3) cross-tab adoption test via `events.emit('chronograph.active', ...)`, (4) recents.add call sites unchanged. Targeted vitest run on the worktree (no coverage) is under 1 s. See [[b21-settings-cog-review]], [[b23-sticky-settings-header-review]], [[b1-adjust-timer-review]].
