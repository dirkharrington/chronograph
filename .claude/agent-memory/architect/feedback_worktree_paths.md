---
name: worktree-paths
description: Write only where the caller's task says (main checkout or own worktree); never into another agent's worktree under .claude/worktrees/
metadata:
  type: feedback
---

Build every Edit/Write path from the root the task names. If the task says "work only in the main checkout", every path
starts `/Users/dirk.harrington/Downloads/chronograph/` and must NOT contain `/.claude/worktrees/`, even though the
session's git branch is a `worktree-agent-*` branch. If the task names no root, use your own worktree, never the main
checkout and never a builder's worktree.

Incidents (2026-12-11): one Edit hit the main checkout's `contracts/CHANGELOG.md` while assigned a worktree; later a
design update landed in a builder's worktree, and the caller then said "work only in the main checkout". The
write-scope guard blocked neither.

**Why:** the main checkout is the default branch the gate and builders read; a builder's worktree is someone else's
in-flight branch. A stray edit in either bypasses review or corrupts a build.
**How to apply:** before each Edit/Write, compare the path prefix with the root the task gave. Reading a builder's
worktree to align rules with in-flight code is fine. Related: [[devsecops-memory-location]].
