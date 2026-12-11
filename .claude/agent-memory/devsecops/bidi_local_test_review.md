---
name: bidi-local-test-review
description: Review of tests/lint/bidi.test.ts (local Trojan Source guard in test:ci, cc91556 / head 7556da6); working-tree-vs-blob gap, media allow-list gap, probe harness
metadata:
  type: project
---

Reviewed 2026-12-11, branch worktree-agent-a8604ff6d39d6ed8a @ 7556da6, PASS WITH NOTES.

Probe method: `git clone --branch <b>` into the scratchpad, symlink node_modules from the main checkout, then for each case commit/stage/rm a file holding bytes from `printf '\xe2\x80\xae'`, run `npx vitest run tests/lint/bidi.test.ts`, `git reset --hard` + `git clean -fd -e node_modules`. About 1 s per case.

Caught: staged-not-committed, NUL-bearing .md, extensionless, .svg, CR-only lines, space/non-ASCII path, tracked symlink (target read), gitlink dir (EISDIR throws, fail closed).
Missed:
- **Low (the main gap):** it reads the working tree, not the committed/index blob. A committed bidi file that is then `rm`ed (ENOENT skip), marked skip-worktree, or reverted only in the working copy passes. CI (fresh checkout) would catch all three. Fix: scan index blobs (`git ls-files -s -z` + `git cat-file --batch`) and treat ENOENT as "scan the blob", not "skip". Owner ux-frontend (tests/ is app source for the hook).
- **Low:** text content under an allow-listed extension (.png, .ICO, .ts.webp) is skipped; CI's grep -I catches it. 17 text fixtures already exist under tests/assets/fixtures/good/ with .png/.webp/.mp3 names (start "fixt"). Fix: skip a media-extension file only when its magic bytes match (RIFF..WEBP, 89 PNG, ID3 / FF Ex-Fx, etc.).
- Info, same as CI: untracked files, UTF-16 sources, overlong 4-byte forms (decoders give U+FFFD, harmless), U+200E/U+200F/U+061C not in the set.
Allow-list is justified: scanning media with `-a` gives 1 hit today (src/assets/backgrounds/milky-way.webp) in about 2 MB.

**Why:** this test is the only automated bidi check builders see (no remote, CI never runs), so its gaps versus the CI step matter.
**How to apply:** if the blob-scan fix lands, re-run the probe cases D/E/G (rm, worktree revert, skip-worktree). See [[bidi-ci-step-review]], [[scanner-quirks]].
