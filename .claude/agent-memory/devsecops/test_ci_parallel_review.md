---
name: test-ci-parallel-review
description: perf/test-ci-parallel e5581a2 review (security-rules.test.ts split into 8 files, parallel test:ci script) - PASS WITH NOTES; split-parity and exit-status probe methods
metadata:
  type: project
---
e5581a2 (2026-12-15): PASS WITH NOTES, Info only.

Methods that worked (reuse for any future test-file split or shell test:ci change):
- Split parity: sorted, whitespace-stripped line multiset of old file vs concatenated new files; only import/export/describe/pragma lines may differ. Then run old file (copied back into an extracted tree) and new files with `--reporter=json --outputFile`, compare Counter of (title, status). Here 234 = 234, identical titles.
- test:ci exit status: stub `vitest` in PATH that exits 0/1 or kill -9/-11 itself by mode; run the script string under /bin/sh, bash, dash. Drive the loop from bash, not zsh (zsh does not word-split `set -- $pair`, which gave false all-zero results once). Stub `mktemp` to fail too.
- Coverage gate: add an uncovered src file in the scratch tree; test:ci must exit 1 with threshold errors.
- Scratch tree from `git archive` + node_modules symlink: put node_modules in .git/info/exclude, or the bidi test reads the indexed symlink and fails EISDIR (see [[photo-text-contrast-review]] note on git index).

Branch was behind main (PR #84 split CI into static/unit/e2e shards), so two-dot `git diff origin/main <sha>` shows a spurious ci.yml revert; use three-dot and `git merge-tree` to confirm the branch does not touch ci.yml.
