---
name: webkit-container-build
description: ci/webkit-playwright-image e4de2f5 (built 2026-12-21): E2E WebKit in MCR Playwright image; image tool facts, runner.temp vs $RUNNER_TEMP, layer-listing method
metadata:
  type: project
---

Built (not reviewed) 2026-12-21, e4de2f5 on 293c922. Why: two WebKit runs died in apt (packages.microsoft.com 403;
azure Ubuntu mirror stall to timeout) and "E2E WebKit" is a required check.

- Image v1.65.2-noble index sha256:d25b33f3... (same as [[playwright-image-review]]); webkit layer holds webkit-2388
  (matches playwright-core 1.65.2 browsers.json), pw_run.sh is the launch path (coreBundle EXECUTABLE_PATHS).
- **Image tool facts** (from streamed layer listings, no pull: `curl blob | tar -tzvf -`): has bash, openssl,
  update-ca-certificates, /usr/local/share/ca-certificates, git, node (nodesource 26.x), zstd; NO sudo, NO shellcheck.
  So e2e-tls.sh got an `as_root` helper (id -u 0 -> direct) and shellcheck moved to ci.yml's lint job.
- `${{ runner.temp }}` can expand to the HOST path in container jobs (actions/runner issue, PR 1762 partial fix);
  run blocks export the TLS paths from `$RUNNER_TEMP` instead.
- Proof plan: DEBUG=pw:webserver logs vite preview's `Local: https://localhost:4173/` with a [WebServer] prefix;
  `--project=desktop-webkit` exists only when the TLS pair is set (playwright.config.ts).
- Required checks note: a job skipped via `needs:` reports success, so never gate a required job on a lint job.

**How to apply:** when reviewing this branch, confirm the CI log lines (Initialize containers digest, no apt step,
"WebKit revision 2388 matches the image", probe ok lines, [WebServer] https URL).
