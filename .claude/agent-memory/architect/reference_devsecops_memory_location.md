---
name: devsecops-memory-location
description: Where to read the up-to-date devsecops notes (lint selectors, checker gaps) when a task cites them; worktree copies lag
metadata:
  type: reference
---

When a task says "selectors are verified in .claude/agent-memory/devsecops/...", read the **main checkout's** copy
(`/Users/dirk.harrington/Downloads/chronograph/.claude/agent-memory/devsecops/`), not the worktree's. On 2026-12-10 the
worktree copy of `scanner_quirks.md` was older and lacked the W2C ESLint selectors.

**Why:** architect runs in a git worktree created from main's last commit; devsecops writes memory in the main checkout
without committing it.
**How to apply:** for any cited devsecops note, Grep the main checkout path first. Related: [[asset-schema-checker]].
