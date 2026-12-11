---
name: recents-ui-review
description: F16 Recents UI (RecentsArea/Grid/Sheet, PresetChips) review 2026-12-11 at a376672; BLOCK on bidi literal only, id/index and focus analysis
metadata:
  type: project
---

F16 (branch worktree-agent-ac9c3c503abf17b05, head a376672, reviewed 2026-12-11): BLOCK only for the literal U+202E
in Recents.test.tsx:76 (see [[scanner-quirks]], 4th bidi recurrence). The app code itself was clean:
- Scanner evasion gone: CSS @media strings are exactly MEDIA.belowDesktop and MEDIA.phone; useLayout for structure; no
  matchMedia, innerWidth, numeric style or string-built queries (checks from [[breakpoint-scanner-review]]).
- Delete is by id against the store's live snapshot (removeRecent no-ops if absent); restart is by index but resolved
  against the same render snapshot the buttons came from (useRecents closure), so no wrong-entry under cross-tab updates.
- Storage decoder enforces UUID ids, dedupes ids and merge keys; labels go through toDisplayLabel and render as React
  text/attributes; DOM id `recent-restart-<uuid>` looked up with getElementById (no selector injection).
- Info (ux-frontend): focus is moved to the neighbour before remove(); if another tab removed that neighbour in the same
  tick, focus falls to body. wantHeadingFocus can stay armed if remove() is a no-op and fire on a later render.

Re-review 912b8eb (2026-12-11): escape fixed, no bidi in branch, scan all-zero, PASS WITH NOTES. The heading-focus
request now stores list length and fires only if the list shrank; residual Info: a no-op remove (stale render) leaves it
armed until the next render, which focuses the heading only if that render shows a shorter list.

**Why:** Re-review after the bidi fix should only need the escape check plus a diff of anything else that changed.
**How to apply:** On re-review, confirm `'a\u202Eb'` escape, git grep clean, and diff a376672..new head for other changes.
