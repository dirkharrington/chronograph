---
name: b29c-webkit-offline-review
description: B29c test/b29c-webkit-offline 377f8ea (2026-12-15) PASS; localhostUpgrade shim removal, framed.spec route.fetch judged not a risk
metadata:
  type: project
---

test/b29c-webkit-offline 377f8ea vs 706a11f, 2026-12-15: **PASS**. e2e-only, 4 files, 42 deletions.

Verified: shim gone (plan check (1) grep over e2e prints nothing; 8 hits on base as positive control); skip removals drop only the skip blocks and the now-unused `browserName` param (check (4)); csp fixture and csp-guard reporter byte-unchanged; no new screenshot call; team scan clean (gitleaks, semgrep, osv, trivy, zizmor); bidi grep clean.

e2e/framed.spec.ts:120 `route.fetch()`: not a risk. Unlike the shim, no URL/scheme rewrite (same request, pass-through), `page.route` scoped to one test, describe is Chromium-only (skip at :43), and the ACAO `*` it adds matches what Pages sends (accepted, ASVS 14.5.3, docs/security/hosting.md). Test code, never shipped.

Open (not a security finding): plan check (3) (WebKit list output shows the three un-skipped files passed, probe `ok`, CA log) is proven only by the PR's e2e-cross-browser run. See [[b29a-webkit-tls-review]].
