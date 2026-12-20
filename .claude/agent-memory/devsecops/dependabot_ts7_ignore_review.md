---
name: dependabot-ts7-ignore-review
description: 22e6ffb (ci/followups-ts7-ignore) PASS; Dependabot ignore typescript >=7 semantics vs security updates; YAML semantic-diff method for comment-only workflow changes
metadata:
  type: project
---

22e6ffb reviewed 2026-12-16, PASS. npm block `ignore: typescript >=7.0.0`; ci.yml comment-only (needs-count four -> five, unit-app comment moved back).

- Dependabot docs (options reference, `ignore` carries the Security-updates shield): ignore conditions also filter SECURITY updates. So a fix only in TS >=7 would get no Dependabot PR; 6.x security/version PRs still flow. Acceptable: typescript is a dev-only compiler (6.0.3 exact pin), nothing ships, and osv-scanner/trivy in CI read the lockfile independently of Dependabot ignores (ASVS 14.2.1 / 10.3.2 detection preserved).
- Info: typescript-eslint 8.75.0 peers typescript `>=4.8.4 <6.1.0`, so a 6.1.x bump will also hit a peer conflict; fails closed (CI/npm ERESOLVE), no ignore needed. Re-check when removing the ignore.
- Method: `git show base:f` / `head:f` into scratchpad, `pipx run --spec pyyaml==6.0.3` and compare `safe_load` dicts: equal => comment-only. Then diff the per-update dicts for dependabot.yml.

See [[ci-test-speed-review]], [[scanner-quirks]].
