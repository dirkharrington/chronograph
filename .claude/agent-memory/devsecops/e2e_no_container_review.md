---
name: e2e-no-container-review
description: ci/e2e-no-container e470ec1 (e2e on runner, hash-pinned chromium-headless-shell zip, no installer) PASS WITH NOTES; probe harness for the integrity/wait steps, registry launch facts
metadata:
  type: project
---

Reviewed 2026-12-16, e470ec1 (on 933c46e, dcdc4de; PR #97), independent re-review. PASS WITH NOTES (Info only). The 933c46e Low (hash checked after Playwright's unzip; FFmpeg unhashed) and Info (tree hash ignored symlinks) are closed.

- **Order verified:** checkout (no creds) -> background curl (`--proto =https --tlsv1.2`, redirects also limited by --proto) -> setup-node (same SHA as other jobs) -> `npm ci --ignore-scripts` -> `npm audit signatures` -> build (tsc + vite, no browser) -> wait -> integrity (zip sha256 first, then npx version, browsers.json rev + browserVersion vs URL, unzip, non-file/dir reject, single top dir + exec, tree hash, marker last) -> playwright test. Semantic YAML diff (ruby -ryaml): only e2e steps/env/container changed; permissions, required, other jobs identical; dependabot.yml comment-only.
- **Registry (playwright-core 1.65.2 coreBundle.js):** launch only checks `canAccessFile` on `<dir>/chrome-headless-shell-linux64/chrome-headless-shell`; INSTALLATION_COMPLETE is installer-only. Linux cache dir = `XDG_CACHE_HOME || ~/.cache` while the step uses `$HOME/.cache` (Info: mismatch fails closed, availability only). cftUrl = cdn.playwright.dev `builds/cft/<browserVersion>/linux64/...`. All 9 Chromium legs passed at e470ec1 with zip and tree hash matching (287 files).
- **Probe harness:** extract run blocks with ruby YAML to scratchpad, fake npx in PATH (pass FAKE vars through `env -i` args, not the outer env), fake browsers.json, tiny zips built with `zip -qry` (symlink, dir symlink, two top dirs, top file, non-exec). All fail closed; wait step fails on rc!=0, empty status, dead pid, missing pid file, file:// and http:// URLs.
- Info: build-time dependency code could swap files between checks and launch, but it already has same-job code execution, so not a boundary.

Related: [[playwright-image-review]], [[ci-test-speed-review]], [[scanner-quirks]]
