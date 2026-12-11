---
name: worktree-paths
description: Architect runs in a git worktree; every Edit/Write path must start with the worktree root, never the main checkout path
metadata:
  type: feedback
---

Always build absolute paths from the worktree root (`.../chronograph/.claude/worktrees/<agent-id>/...`), never from the
main checkout (`.../chronograph/contracts/...`). On 2026-12-11 one Edit hit the main checkout's `contracts/CHANGELOG.md`
by typing the short path; the write-scope guard did not block it, and it had to be reverted by hand.

**Why:** the main checkout is the default branch other agents and the merge gate read; a stray edit there bypasses review.
**How to apply:** before each Edit/Write, check the path contains `/.claude/worktrees/`. Related: [[devsecops-memory-location]].
