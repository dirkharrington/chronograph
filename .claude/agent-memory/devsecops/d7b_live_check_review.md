---
name: d7b-live-check-review
description: D7b check-pages.sh + verify job (88727be, 2026-12-12) PASS WITH NOTES; raw-fetch vs checkout decision, HTML-parse fail-opens, fixture probe harness
metadata:
  type: project
---

D7b review, head 88727be on worktree-agent-ad0f0cace2722f159 vs main a1a4848 (2026-12-12): PASS WITH NOTES.

- **Raw fetch decision:** verify job (`permissions: {}`) curls check-pages.sh from raw.githubusercontent.com at `$GITHUB_SHA`. Accepted as better than sparse checkout + contents: read: same trust root (GitHub TLS), immutable SHA that is not attacker-chosen (so the fork-network/impostor-commit issue doesn't apply), no extra action pin, shellchecked in the same run via `$/` ci.yml. Availability risk: unauthenticated raw rate limits (429 retried by `--retry 3`); failure is post-deploy, red job only. ASVS 4.1.3, 10.3.2.
- **Fail-closed probes passed:** no/extra args, missing slash, `..`, `?`, `@`, leading `-` host, http scheme, jq missing from PATH, unresolvable host, duplicate CSP meta, entity in CSP content, unquoted content: all exit 1. Runs clean under /bin/sh and /bin/dash against live site.
- **Low (owner devsecops):** (b)/(c) regex parse fails open on: CSP meta inside `<!-- -->` (browser has no CSP), duplicate `content` attribute (sed greedy takes last; HTML uses first), `<meta/name=referrer content=unsafe-url>` or `name="&#114;eferrer"` after the real one (last referrer meta wins). Threat is host-side tampering only (D2 checks exact bytes pre-upload). Fix proposed: build job outputs sha256 of dist/index.html, sw.js, manifest; verify compares live bytes.
- **Info:** woff2 "none shipped" acceptable today (glob includes woff2, 600 KB cap); tripwire suggested (fail if fetched CSS mentions .woff2 but no candidate). No check-pages.test.sh; shellcheck not run locally, CI is first run.
- **Probe harness:** copy the script, replace `fetch()` with a fixture lookup keyed on `$3` (index/manifest/sw/http/asset-*), feed sed-mutated live index.html. Python splice: from `fetch() {` to the next `\n}\n`.
- Verdict file is written by the team hook from the handback `Verdict:`/`Branch:` lines; don't write `.team/verdicts` yourself.
