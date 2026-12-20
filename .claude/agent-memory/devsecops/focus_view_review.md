---
name: focus-view-review
description: B9 focus view (30316cc, contract 1.18.0, risk T19) review: Esc-never-stops reasoning, fullscreen rejection paths, grace uses wall clock
metadata:
  type: project
---

B9 focus view at 30316cc reviewed 2026-12-15: PASS (Info only).

- Esc safety rests on `resolveShortcut` (src/input/shortcuts.ts ~l.51): repeat -> null, `ctx.focusView` -> leaveFocusView before the stop branch; Alt+Esc falls into the Alt branch and returns null; modalOpen/isComposing return null first. CommandBar's own Esc handler only clears/blurs, never stops.
- Fullscreen exit before/after keydown: either order ends in no stop (keydown first -> leave(); fullscreenchange first -> 1 s grace via `keysInFocusView`).
- `createFullscreenPort` swallows reject and sync throw (also a non-promise return, via TypeError in try). Store ignores fullscreenchange unless it owns fullscreen; stale grant after leave() exits.
- Info: grace uses `Date.now()` (wall clock). Backward jump lengthens grace (fail-safe); forward jump shortens it. Not worth a finding unless the grace becomes security-relevant.
- Verdict file is written by the report hook from the handback lines; see [[photo-text-contrast-review]].
