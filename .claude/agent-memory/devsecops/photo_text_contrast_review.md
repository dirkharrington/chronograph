---
name: photo-text-contrast-review
description: fix/photo-text-contrast 761137f PASS (2026-12-12); data-bg boolean-derived, direct-text tokens, e2e pixel-contrast spec with scoped axe color-contrast disable
metadata:
  type: project
---

fix/photo-text-contrast (head 761137f, base main d746410) reviewed 2026-12-12: PASS, no findings.
- data-bg is `onPhoto ? 'photo' : 'plain'` from `findBackground(manifest, id) !== undefined` (App.tsx:55,63): a boolean, never the stored string.
- No CSP/index.html/vite/public changes. The e2e spec uses CSSOM setProperty/removeProperty only, and decodes screenshots in a throwaway about:blank page in the same context (the CSP guard init script runs there too; that page is closed before teardown).
- `disableRules(['color-contrast'])` is on one local AxeBuilder in e2e/photo-contrast.spec.ts; fixtures.ts expectNoAxeViolations and shell.spec are unchanged.
- Method: `git archive` into the scratchpad, symlink node_modules, then `git init && git add -A`. Without an index, tests/lint/bidi.test.ts fails with "expected 0 > 0"; that is a harness artefact, not a finding. Check port 4173 is free before running `CI=1 npx playwright test` (reuseExistingServer could pick up another worktree's server).
- Verdict files are written by the `report` hook from the final Verdict/Branch lines (team_hooks.py ~l.580); devsecops can't write .team/ directly.

Related: [[f21-e2e-review]], [[background-css-sink-review]].

<!-- merged from agent-aaf85074d82a78d5b -->
- perf/e2e-photo-contrast 736971f (2026-12-15) PASS: worstRatio's luminance + top-5% mean moved into the scratch page; maths matches Node `lum`/`toLinear` (still used at l.403), thresholds 3/3/4.5 unchanged, only the base64 PNG is interpolated.
