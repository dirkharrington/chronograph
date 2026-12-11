---
name: breakpoint-scanner-review
description: F10c tokens-usage scanner (design 7.1) reviewed PASS WITH NOTES 2026-12-11; known non-evasive gaps and how to probe it
metadata:
  type: project
---

F10c (ba1f1b4, reviewed 2026-12-11, PASS WITH NOTES) added src/theme/breakpoints.ts (MEDIA, useLayout) and rewrote
tests/theme/tokens-usage.test.ts as a rules 1-6 scanner. It is a design-token quality gate, not a security control,
so its gaps were raised as Low/Info. ASVS: no direct requirement.

Gaps that a normal author could hit without trying to evade (raised Low, owner architect for the rule text, then the builder):
- React numeric style values (`style={{ width: 640 }}`, React adds px) and `innerWidth < 640` pass. Design 7.1 prose forbids the second, but no rule checks it.
- Range syntax in TS strings passes: `'(width < ' + n + 'px)'`. Rule 3 only matches strings that are just a unit, and rule 5 needs a min-/max- prefix.
- MEDIA_RE is case-sensitive (`@MEDIA (max-width: 40vw)` passes). Lengths are only px/rem/em, so `@container (inline-size > 30ch)` passes even though design says container queries with lengths are forbidden. `@import url() (media)` preludes are not checked.
Deliberate evasion (Info, accepted as review-only): CSS escapes (`12\70 x`), `1e1px`, `'p'+'x'`, `\x70`, fromCharCode, `window['match'+'Media']`.

**Why:** If a later branch (F17/F19 responsive work) adds a responsive rule through one of these gaps, it is the same pattern as F16's `${'px'}` trick and should be caught in review.
**How to apply:** When reviewing responsive or layout branches, grep the diff for numeric style values, `innerWidth`, `(width <` and `@container`. If one of these recurs, propose the scanner rule; don't add another note. Probe harness: sed the `const BREAKPOINTS_FILE`..`function walk` block out of the test into the scratchpad, export scan, copy MEDIA into media.ts, then run with `node probe.ts` (Node 25 runs .ts directly). See [[scanner-quirks]].
