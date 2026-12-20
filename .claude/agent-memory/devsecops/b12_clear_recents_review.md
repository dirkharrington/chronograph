---
name: b12-clear-recents-review
description: B12 clear all recents (feat/b12-clear-recents 9d82628) PASS WITH NOTES; gated remove, wake re-read never writes, commit() has no read-before-write
metadata:
  type: project
---

B12 at 9d82628 reviewed 2026-12-15 against aa0f9a2: PASS WITH NOTES, Info only. Scan: 5 ran, 0 failed, all clean.

- `RecentsStore.clear` calls the version-gated `storage.remove(recentsKey)` (not `forceRemove`), then adopts `{pinned, recents: []}`; pins are never written. A newer-version key reads as [] so `canClear` is false and nothing is offered.
- Wake re-read (`visibility.onWake`: visibilitychange, pageshow, focus) reads both keys through the decoders and only adopts; never writes. It closes the stale-tab resurrection path for frozen/bfcache tabs.
- Residual (Info, pre-existing model): `commit()` writes the in-memory list without re-reading, so a tab that missed a storage event and got no wake would resurrect cleared items on its next start. Last-writer-wins by design.
- Dialog: static text, focus on Cancel, mounted only while `confirming && canClear` (another tab clearing closes it); shortcuts off via `dialog[open]` with an e2e positive control.
- Method that worked: lint a new e2e spec from the branch without a checkout via `git show <sha>:e2e/new.spec.ts | npx eslint --stdin --stdin-filename e2e/<existing>.spec.ts`.

**How to apply:** for later bulk-delete or import features, check gated remove vs forceRemove, that wake/external paths never write, and whether writes re-read first. See [[b10-rename-review]], [[b4-pinned-timers-review]].
