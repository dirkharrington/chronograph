---
name: followups-may-not-land
description: Follow-up bullets in design section 11 ("F10 splits border/divider") can be merged as done without landing; verify on main before building on them
metadata:
  type: project
---

Follow-ups written as bullets under a task (not as their own table row with a check) have silently not landed. On
2026-12-11 the F10 follow-up from contract 1.1.0 (split `--color-border`/`--color-divider`, contrast test checks border)
was found missing on main: tokens.css still had the 1.0.0 border values, no divider. It became task F10c (contract 1.6.0).

**Why:** bullets carry no check of their own, so the verify hook and devsecops review never prove them.
**How to apply:** when a request touches something an earlier follow-up promised, grep main for it first; prefer giving
every follow-up its own task row with a check instead of a bullet. Related: [[devsecops-memory-location]].
