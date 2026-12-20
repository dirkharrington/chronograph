---
name: plan-rows-location
description: Callers ask for task lists "in PLAN.md", but root PLAN.md is outside the architect write scope; task rows go in design section 11
metadata:
  type: project
---

Task rows (output, check, files) live in `docs/architecture/chronograph.md` section 11, never in root `PLAN.md`.
On 2026-12-13 (B1) the caller asked for a "B1 task list in PLAN.md"; the hook scope is `docs/` and `contracts/` only, so
the rows went into section 11 as "#### B1: ..." (IDs B1a-B1d), and the hand-off said so.

**Why:** PLAN.md is the user's original requirements draft; the guard blocks writes outside docs/ and contracts/.
**How to apply:** for backlog items (B-numbers) add a "#### Bn" subsection in section 11 before "### Backend tasks",
and tell the caller PLAN.md was not touched. Related: [[negative-checks-positive-control]], [[followups-may-not-land]].
