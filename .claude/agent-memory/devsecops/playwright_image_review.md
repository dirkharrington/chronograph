---
name: playwright-image-review
description: ci/playwright-image f07e31c (e2e in digest-pinned MCR Playwright image) PASS WITH NOTES; MCR digest method, check probes, Dependabot gap for container images
metadata:
  type: project
---

Reviewed 2026-12-15, f07e31c on e3b16f3 (ci.yml only), independent review. PASS WITH NOTES (Info only).

- **Digest method (no pull):** `curl -sSI -H 'Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json' https://mcr.microsoft.com/v2/playwright/manifests/<tag>` gives Docker-Content-Digest; GET the body and `shasum -a 256` it to confirm. v1.65.2-noble and v1.65.2 both = index d25b33f3...; amd64 3f936b2f..., arm64 84e34788.... MCR needs no token.
- Order kept for ASVS 10.3.2: checkout (persist-credentials false), Node check (image node only), `npm ci --ignore-scripts`, `npm audit signatures`, then the first dependency code (`npx playwright --version`).
- Probes (scratchpad, awk-extracted run blocks, fake node/npx in PATH, browsers dir substituted): Node check fails on 260.x, 25.x, 2.6, empty/blank .nvmrc, `*`, `lts/*`, `26.`, node missing; passes 26 vs 26.3.0 and exact. Playwright check fails on version mismatch, trailing space, npx failure, unset/other PLAYWRIGHT_BROWSERS_PATH, revision mismatch, missing entry, non-numeric rev, bad/missing browsers.json, missing INSTALLATION_COMPLETE, non-executable binary. Dir naming `chromium_headless_shell-<rev>` and `chrome-headless-shell-linux64/chrome-headless-shell` confirmed in playwright-core 1.65.2 coreBundle (revisionOverrides would give a `_special` dir: fails closed, availability only).
- Root/--no-sandbox: Playwright's bundled Chromium already ran with --no-sandbox on Linux; job containers get docker.sock but the hosted runner user already has passwordless sudo, no secrets in the job, content is the app's own dist. No finding.
- **Info (devsecops):** Dependabot covers no workflow `container.image` (docker ecosystem = Dockerfile/compose/k8s/devcontainers; github-actions = owner/repo refs). An npm Playwright bump fails clearly at "Playwright version and browsers match the image" with re-pin instructions, so no stale-image silent pass. dependabot.yml header lists only trivy/pipx as hand-bumped; add the image, and consider excluding @playwright/test + playwright from development-minor-patch so the bump arrives alone. Node now frozen to the image's 26.x (setup-node took latest 26.x).
- **0607be9 (2026-12-15) PASS:** `--line-height-text: 1.2` token on body + worstRatio scrollIntoView and fully-in-viewport assert (adds a failure mode only; selectors are spec literals into JSON.stringify). Local `ci/playwright-image` ref lagged at f07e31c; the head lives on origin/ci/playwright-image and worktree branch fix/recents-heading-metrics, so scan that branch name.
- **c5caed7 (2026-12-16) PASS** (ci/dependabot-playwright-note): closes the Info above, comment-only header notes in dependabot.yml + ci.yml. Method: semantic YAML diff with `ruby -ryaml` (python3 has no PyYAML here, so a python check silently fails open); verified image tag/digest, PW_IMAGE_VERSION, step name, lockfile 1.65.2. The development-minor-patch exclusion idea was not taken (still Info).

Related: [[ci-test-speed-review]], [[scanner-quirks]]
