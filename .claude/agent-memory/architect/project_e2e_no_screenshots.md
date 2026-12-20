---
name: e2e-no-screenshots
description: E2E task rows must state that screenshots are never taken inside a spec; photo-contrast's in-memory pixel read is the one existing screenshot() call
metadata:
  type: project
---

Since B12 (2026-12-15) the caller requires every e2e row in design section 11 to say screenshots are **never** taken
inside a spec (B10e's build left a local screenshot call in `e2e/rename.spec.ts`, removed in commit 9e943f0).
`e2e/photo-contrast.spec.ts` legitimately calls `locator.screenshot()` to measure contrast in memory (no file).

**Why:** review screenshots belong outside the specs; a stray call writes files or slows CI.
**How to apply:** in the e2e row, add a check like "`grep -n screenshot e2e/*.ts` lists only the two existing
photo-contrast lines" (that match is the positive control, per [[negative-checks-positive-control]]), and say the
new spec has no `screenshot`/`toHaveScreenshot` call.
