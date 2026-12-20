---
name: b19-presets-always-review
description: feat/b19-presets-always dc4cd42 PASS (2026-12-13); presets constant, scrim alpha 0.35->0.45 monotonic for white text; chip hover glass on photos unmeasured (Info)
metadata:
  type: project
---

feat/b19-presets-always (head dc4cd42, base main 3ce0ab9) reviewed 2026-12-13: PASS, no findings.
- Presets are a module constant `[1,3,5,10,25]` going through `actions.start`; `aria-label="Presets"` is static. No storage, contract, CSP, eslint, fixtures or workflow files touched.
- Scrim: `--scrim-on-dark-photo` is used only by Background `.dark`; all on-photo text is white (`--color-text-on-photo` #fff in every theme), so a darker black scrim can only raise contrast.
- Info: chips sit on opaque `--color-surface`, but `.chip:hover` uses 0.72 glass, and the photo-contrast spec doesn't measure chips. Now always visible on photos, not just in the empty state.
- Harness: the node_modules symlink got staged again (bidi EISDIR). Run `git rm --cached node_modules` and add it to .git/info/exclude before `git add -A` (see [[photo-text-contrast-review]], [[bidi-local-test-review]]). Results: 1355 unit tests, 100% coverage, 46 e2e passed (photo-contrast, recents, a11y, csp-guard).
