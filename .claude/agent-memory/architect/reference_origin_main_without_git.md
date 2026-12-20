---
name: origin-main-without-git
description: The architect has no Bash; to honour "read origin/main's files", compare .git ref files, then read the working tree
metadata:
  type: reference
---

Callers often say "read origin/main's files" (because a builder PR may merge meanwhile). The architect has no Bash
or git, so: Read `.git/refs/heads/main` and `.git/refs/remotes/origin/main` (fall back to `.git/packed-refs`). If both
hold the same SHA as the caller's commit and the session is on `main`, the working tree is origin/main; say which SHA
was read in the hand-off. A newer remote commit can't be fetched; note it as a risk instead (B10, 2026-12-14: main =
origin/main = eeae5f9, B8 build PR #46 not yet merged, so B10d was made to depend on it).

Related: [[worktree-paths]], [[followups-may-not-land]].
