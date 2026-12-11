---
name: bidi-local-test-review
description: Review history of tests/lint/bidi.test.ts (local Trojan Source guard in test:ci) through dafc14a; probe harness, mutation probe for the env self-test, Info residuals
metadata:
  type: project
---

**Re-review 2026-12-11, branch worktree-agent-a8604ff6d39d6ed8a @ 793e6ca: PASS WITH NOTES.** Earlier rounds: 7556da6 and 6710035, both PASS WITH NOTES.

What 793e6ca does:
- Every git call goes through `git()`/`gitEnv()`, which strips GIT_* and sets GIT_CONFIG_GLOBAL=/dev/null and GIT_CONFIG_NOSYSTEM=1.
- HEAD blobs come from `ls-tree -r -z HEAD` in the same cat-file batch.
- A media file is skipped only when its signature matches AND a NUL appears in the first 8000 bytes, the same rule as CI's `git grep -I`.

Probe results at 793e6ca:
- All caught: A-N, including G/H (`git rm --cached`, staged clean revert) and E/F/F2 (media header followed by text).
- The GIT_INDEX_FILE, GIT_DIR, and GIT_DIR+GIT_WORK_TREE runs leave the real index byte-identical.
- No temp dirs are left behind. 51 tests run in about 1 s.
- A PNG signature followed by NUL and then bidi is skipped. CI skips it too, so this is parity (Info).

Residuals (as of 793e6ca, updated for dafc14a):
- **Closed at dafc14a (re-review 2026-12-11, PASS WITH NOTES):** the GIT_* self-test now targets a decoy temp repo. Mutation probes: with the gitEnv filter removed, the gitEnv asserts fail and the real index is unchanged. With the filter AND the gitEnv asserts removed, the decoy sha256 assert alone fails. Probes A-N are unchanged; 51 tests run in about 1.1 s. Only Info residuals remain.
- **Info:** stripping GIT_INDEX_FILE for ROOT means a future pre-commit hook would scan .git/index instead of the commit's temporary index. The disk scan mostly covers this. Also open: UTF-16 without a BOM, and bidi only in a filename.

**Probe harness:** `git clone --branch <b>` into the scratchpad. Add `node_modules` to `.git/info/exclude` BEFORE symlinking it, or `git add -A` stages the symlink and scanDisk throws EISDIR. Script: scratchpad tools/probe.sh (cases A-N; reset = `git reset --hard <head>` + `git clean -fd -e node_modules`). Env check: `env GIT_DIR=$PWD/.git npx vitest run tests/lint/bidi.test.ts`, then compare `shasum .git/index` and `git status`.

**Why:** this test is the only automated bidi check builders see (no remote, CI never runs), so its gaps versus the CI step matter.
**How to apply:** if the test changes again, re-run A-N and the env runs, and confirm the self-test never targets the real repo. See [[bidi-ci-step-review]], [[scanner-quirks]].
