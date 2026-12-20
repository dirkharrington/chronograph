---
name: b29a-webkit-tls-review
description: B29a ci/b29a-webkit-tls c617c88 (2026-12-15) PASS WITH NOTES; per-run e2e CA (T21) probe method, indented-detail workflow-command Low, CI evidence pending
metadata:
  type: project
---

ci/b29a-webkit-tls c617c88 vs 5c608c8, independent review 2026-12-15: **PASS WITH NOTES**. No PR or CI run existed yet, so B29a checks (1)-(3) (probe ok lines, CA log, WebKit step) were still unproven on a runner.

Verified: T21 mitigations all present (nameConstraints, pathlen:0, 1 day, CA key rm'd right after leaf signing, files in $RUNNER_TEMP/e2e-tls mode 600, logs show only cert fields, upload paths list only playwright-report/{firefox,webkit} and test-results/{firefox,webkit}); workflow `on`, permissions, continue-on-error, `uses:` set unchanged; no `${{ }}` in run:; CHRONOGRAPH_E2E_TLS only in e2e-cross-browser.yml and the two scripts. Team scan clean (gitleaks, semgrep, osv, trivy, zizmor).

Probe method (macOS, no sudo): `git show` the script to scratchpad, strip the system-store block with perl, run with RUNNER_TEMP/GITHUB_WORKSPACE in scratchpad. Guard probes (relative, inside workspace, equal to workspace, existing dir) all fail. A copy that keeps ca.key showed name constraints reject DNS:example.com, localhost.evil.com, IP 127.0.0.2, and pathlen:0 rejects an intermediate; a CN-only leaf passes chain-only verify but fails -verify_hostname (moot: key deleted).

Low (devsecops, ASVS 7.3.1, L2 nearest): webkit-tls-probe.mjs `detail()` claims indentation stops workflow commands; the runner TrimStart()s before matching `::` (see [[scanner-quirks]]). Impact nil here (PR code already controls the job, contents: read, no secrets). Fix: prefix with `webkit-tls-probe:` or neutralise `::`.

Info: shellcheck runs only in the non-blocking job; no trust removal relies on the single-use GitHub-hosted runner (inert anyway once the key is gone).

**How to apply:** at the B29b/B29c review, confirm the PR run's probe untrusted `ok` line and the CA log (design 10.1 asks for it), and recheck the detail-line fix.
