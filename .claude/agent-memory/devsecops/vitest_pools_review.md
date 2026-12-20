---
name: vitest-pools-review
description: perf/vitest-pools e21c9df PASS (vitest projects app-vm vmThreads + threads); list/run/coverage parity method, vmThreads isolation probe
metadata:
  type: project
---

Reviewed 2026-12-16, perf/vitest-pools e21c9df vs main 1172183, vitest.config.ts only (vitest 5.1.2). PASS.

- Parity: scratch `git worktree add --detach` of origin/main + symlinked node_modules (use a FRESH dir name; a leftover scratch dir makes `worktree add` fail silently if stderr is discarded). `CI=1 vitest list [src/|tests/] --json` and `vitest run --reporter=json` multisets (relpath, fullName) identical: list 1092 entries/74 files, run 1276 (55 files) + 667 (19 files). The single duplicate fullName in tests/ exists on main too. No file in both projects; threads = src/pwa/pwa.test.ts + 19 tests/ files.
- Coverage: totals identical to main (2432/1456/656/2089, 100%); `vitest run --coverage src/pwa/` fails thresholds rc 1, so root thresholds still enforced with projects.
- Isolation: `--project app-vm --sequence.shuffle` x4 seeds and `--maxWorkers=1` x2 all pass (54 files, 1268 tests). Scratch probe (4 files asserting fresh globalThis, localStorage, DOM, module state) passes on vmThreads maxWorkers 1; negative control threads+isolate:false fails 3/4, so the probe is sensitive.
- tests/ moved forks -> threads (process.chdir unsupported in workers would fail loudly; none do).

Related: [[ci-test-speed-review]]
