---
name: webkit-https-harness
description: B29 (2026-12-15) moves the WebKit e2e project to HTTPS on localhost with a per-run CA; rests on an unverified assumption that Playwright's Linux WebKit trusts the system store
metadata:
  type: project
---

B29 (design 10.1, Q57-Q61) chose an HTTPS `vite preview` with a name-constrained per-run CA, trusted only on the CI
runner, over a live-site check or a CSP-less test build. Whether Playwright's Linux WebKit reads the system trust
store after `update-ca-certificates` was NOT verified (Playwright issue #28967 covers only Chromium and Firefox, which
don't). B29a's probe settles it; the fallback is `ignoreHTTPSErrors` on the WebKit project (Q60), then a live-site check.

**Why:** WebKit applies `upgrade-insecure-requests` to http://localhost and Playwright can't route SW script fetches;
three specs (offline, background-rotation "works offline", toast-placement) were skipped for that one cause.
**How to apply:** before designing more WebKit e2e work, check whether B29 landed and which trust path won. Playwright
starts an array of webServers in parallel, so never give two entries their own `npm run build`. Firefox and WebKit run
in CI only, never locally (user rule). Related: [[negative-checks-positive-control]], [[workflow-lint-tools]].
