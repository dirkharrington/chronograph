---
name: bidi-local-test-review
description: Review of tests/lint/bidi.test.ts (local Trojan Source guard in test:ci); 7556da6 and the 6710035 blob-scan re-review, the probe harness, the open gaps (index vs HEAD, media header plus text, GIT_* env leak)
metadata:
  type: project
---

**Re-review 2026-12-11, branch worktree-agent-a8604ff6d39d6ed8a @ 6710035: PASS WITH NOTES.**
The fix scans index blobs (`git ls-files -s -z` + one `git cat-file --batch`), skips media only on a magic-byte match, and adds U+200E/U+200F/U+061C plus a UTF-16 BOM check. The earlier 7556da6 gaps are closed: rm, skip-worktree, assume-unchanged+rm, unstaged local revert and a text file named .png all fail now. A missing object fails closed ("not a readable blob"). A newline in a path parses correctly. No temp dirs are left behind. Runtime is about 0.7 s.
Open (none blocking):
- **Medium, GIT_* env leak:** withTempRepo/readBlobs inherit process.env. With GIT_DIR set, temp `git add -A` stages the real repo as all-deleted. With GIT_INDEX_FILE set (pre-commit hooks do this), the real index points at objects in the temp repo. Both reproduced. No hooks exist today. Fix: strip GIT_* (and set GIT_CONFIG_GLOBAL=/dev/null) for temp-repo calls. If this recurs, propose a semgrep rule for `execFileSync('git'` in tests/ without `env`.
- **Low, index vs HEAD:** a commit with bidi followed by `git rm --cached` or a staged clean revert passes, because HEAD is not scanned. Fix: also scan `git ls-tree -r -z HEAD`.
- **Low, header plus text:** a media signature followed by text is skipped, e.g. PNG magic, a `true` .ttf, or `FF F0` .mp3. CI's `git grep -I` catches these because the files have no NUL. Fix for CI parity: skip only when the signature matches AND a NUL appears in the first 8000 bytes. All 17 real tracked media have a NUL there; the 17 no-NUL files are the text fixtures.
- Info: UTF-16 without a BOM, and bidi only in a filename, both pass (CI misses them too).

**Probe harness:** run `git clone --branch <b>` into the scratchpad, then put `node_modules` in `.git/info/exclude` BEFORE symlinking it. Otherwise `git add -A` stages the symlink and scanDisk throws EISDIR. Script: scratchpad tools/probe.sh (cases A-N), reset with `git reset --hard <head>` + `git clean -fd -e node_modules`.

First review (7556da6, PASS WITH NOTES): that version read the working tree only and skipped media by extension.

**Why:** this test is the only automated bidi check builders see (no remote, CI never runs), so its gaps versus the CI step matter.
**How to apply:** when the test changes again, re-run probes G/H (index vs HEAD), E/F (header + text), and the GIT_DIR/GIT_INDEX_FILE env runs. See [[bidi-ci-step-review]], [[scanner-quirks]].
