---
name: test-speed-split-review
description: perf/test-speed 62d52c9 PASS WITH NOTES; test:ci src/ + tests/ split, CI workers 4, CHRONOGRAPH_E2E_PREBUILT helper; partition and coverage probes
metadata:
  type: project
---

perf/test-speed at 62d52c9 (vs c0c284e), reviewed 2026-12-15: PASS WITH NOTES, no findings above Info.

**Why it passed:** vitest 5.1.2 positional filters are path substrings; every included test file sits under `src/` or `tests/` with no overlap (55 + 12 = 67 = 66 baseline + 1 new). Filters do not narrow `coverage.include`: probe `vitest run --coverage src/platform` fails thresholds at ~2.5%, and the full `src/` run reports 70 files fully covered. A filter that matches nothing makes vitest exit non-zero.

**Open notes for follow-ups:**
- PREBUILT is dormant: ci.yml does not set it on this branch, despite the commit message. If wired, set it as step-level env on the Chromium E2E step only (same job, after Build and check-dist); never at workflow level or in e2e-cross-browser.yml.
- `existsSync('dist/index.html')` resolves against cwd, but the webServer runs in the config dir; they diverge only if playwright is run from outside the repo root (Info).

**How to apply:** reuse the subset-filter coverage probe for any future test:ci change. Scratch copy for the bidi test: `git init && git add -A && git rm --cached node_modules` (a symlinked node_modules in the index causes EISDIR). See [[photo-text-contrast-review]].
