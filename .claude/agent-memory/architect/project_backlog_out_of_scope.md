---
name: backlog-out-of-scope
description: BACKLOG.md (repo root) is outside the architect's write scope; the guard hook blocks it even when the coordinator asks
metadata:
  type: project
---

The guard hook limits the architect to docs/ and contracts/, so edits to BACKLOG.md (status row, story heading, open questions) are blocked even when the coordinator's brief asks for them (seen on B6, 2026-12-17).

**Why:** write scope is enforced by ~/.claude/team hooks; agents can't change it.
**How to apply:** don't attempt the edit; record the decision in design section 12 and hand the exact BACKLOG.md replacement lines to the coordinator in the report. The diagram generator is in scope since 2026-12-20: docs/architecture/diagrams/gen.py (running it needs the coordinator). See [[plan-rows-location]].
