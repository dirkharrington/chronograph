---
name: b5-cross-browser-e2e-review
description: B5 ci/b5-cross-browser-e2e 136a216 (2026-12-13) PASS WITH NOTES; non-blocking Firefox/WebKit workflow checks, required-check names via rulesets API, framed.spec skip scope
metadata:
  type: project
---

ci/b5-cross-browser-e2e (bd4d4fc ux-frontend + 136a216 devsecops), reviewed 2026-12-13: **PASS WITH NOTES**.

Verified: e2e-cross-browser.yml pins identical to ci.yml (checkout 3d3c42e, setup-node 8fccf15, upload-artifact cf430e0); contents: read at both levels; persist-credentials false; no `${{ }}` in run:; timeout 30; pull_request + workflow_dispatch only; job-level continue-on-error; own concurrency group. ci.yml still runs `--project=desktop --project=phone` only, so the required job never touches the new projects. Scans clean (gitleaks, semgrep, osv, trivy, zizmor).

Required checks live in a **ruleset**, not branch protection: `gh api repos/<repo>/branches/main/protection` gives 404; use `gh api repos/<repo>/rules/branches/main` (two contexts: "Lint, typecheck, unit tests, build, e2e" and "Workflow hygiene, SAST, dependency and secret scan").

Downloads: playwright-core 1.65.2 (lockfile) hosts are cdn.playwright.dev and playwright.download.prss.microsoft.com (grep lib/coreBundle.js); no PLAYWRIGHT_DOWNLOAD_HOST override in repo. Worktrees have no node_modules; read the main checkout's.

Low (ux-frontend, ASVS 14.4.7): framed.spec.ts beforeEach skips the whole frame-guard describe off Chromium, but only `context.serviceWorkers()` is Chromium-only; the notice/no-command-bar/getRegistrations/swRequests assertions could run on Firefox/WebKit. Not a regression (Chromium coverage in the required job unchanged).

**How to apply:** at the next e2e/CI change, recheck that ci.yml keeps explicit `--project` flags (a bare `playwright test` would now need Firefox/WebKit) and whether the framed skip was narrowed. Related: [[csp-guard-reporter-review]], [[frame-guard-review]].
