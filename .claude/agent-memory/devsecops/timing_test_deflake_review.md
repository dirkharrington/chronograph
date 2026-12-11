---
name: timing-test-deflake-review
description: f457169 de-flake of duration.test.ts (ratio-based ReDoS/linear-time checks) and security-rules.test.ts (warm-up, 60 s timeout); mutation probe method and measured ratios
metadata:
  type: project
---

f457169 (reviewed 2026-12-11, PASS WITH NOTES). Tests only. Wall-clock `< 50 ms` replaced by `expectScalesBelowQuadratic` (n vs 8n, best of 7, ratio < 30; ratio < 200 for the 80-char-bounded parse cases; 5 s hang guard on the large batch).

Stall cause the user confirmed: the rare 255-380 s runs were macOS maintenance sleep (`pmset -g log` durations match), not a hang. Don't chase those as test bugs.

Measured ratios at this commit (3 runs, CPU under load): normaliseLabel 8.0 (limit 30), toDisplayLabel about 1 (input sliced to 160 units), parseDuration 10k cases about 0.4 (O(1) length guard), bounded 80-char parse about 37-38 (limit 200).

Mutation probes (scratch copy via `git archive` + symlinked node_modules, never in the repo):
- quadratic indexOf per ZWJ in dropLooseJoiners: fails, ratio 54.6 > 30, about 5 s.
- toDisplayLabel slice bound removed: fails on the kept `toBeNull()` (functional proof of the bound, not timing).
- exponential CLOCK regex `(?:1\.1\.|1\.(?:1\.))*` on '1.'x40: fails, ratio 7919 > 200.
- quadratic lookahead regex in the whitespace collapse: a heavy quadratic runs synchronously for minutes (large = 300k code points), so vitest's timeout can't fire. Measured: fails on the hang guard (55.6 s > 5 s) after 7 m 48 s. The old `< 50 ms` test failed in about 3 s. The CI job timeout is 30 min. Suggested fix (Info): check the warm-up large() time against HANG_GUARD_MS before the 7 repetitions.
- Scratch copies made with `git archive` fail the 3 tracked-files tests in tests/lint/bidi.test.ts (not a git repo). That's environmental; ignore it.
- Don't start a second run in the scratch copy while a probe is still mutated. The restore only happens when the probe command finishes.

Notes left open (Info, owner ux-frontend): the 'spaces then junk' scaling drops the trailing 'x' (unit = first 2 chars), which doesn't matter while the O(1) length guard rejects first. A diluted quadratic (under about 40% of the small-size cost) can pass ratio 30. Not reachable in prod: every caller bounds input first (toDisplayLabel slice, storage isLabel length check).

security-rules: inventory identical to main (14 describe/it entries, 150 tests pass on both). `vi.setConfig` at module scope sets the 60 s testTimeout/hookTimeout for the file.
