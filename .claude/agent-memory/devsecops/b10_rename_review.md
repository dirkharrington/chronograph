---
name: b10-rename-review
description: B10 rename (feat/b10-rename 1ea173e, re-review 9e943f0) PASS; renameTimer storable() vs isLabel guard, dedupe order matches decoders
metadata:
  type: project
---

B10 rename at 1ea173e reviewed 2026-12-14: PASS, no findings.

- Re-review 2026-12-15 at 9e943f0: only change deletes a leftover `page.screenshot({ path: '/private/tmp/...' })` from e2e/rename.spec.ts (broke CI on PR #50). PASS. Recurring risk: builder-local paths in specs; a `git grep '/private/tmp\|scratchpad' e2e src` check would catch it.
- `storable()` in src/domain/recents.ts (normalised, at most 40 code points) implies the v1 `isLabel` guard in src/storage/keys.ts (it also caps code units at 80, which 40 code points always satisfies).
- `dedupe` keeps the first by id and recentKey, matching decodeRecents (the newest, since order is lastUsedAtMs desc) and decodeSavedList (the first). Rename never touches lastUsedAtMs, so the sort rule still holds.
- The dialog relies on `dialog[open]` in useGlobalShortcuts for modalOpen; e2e has a shortcut positive control.

**How to apply:** for later label-mutating features (edit-in-place, import), check that the write-side predicate implies `isLabel` and that dedupe order matches the decoder. See [[b22-clear-label-review]], [[b4-pinned-timers-review]].
