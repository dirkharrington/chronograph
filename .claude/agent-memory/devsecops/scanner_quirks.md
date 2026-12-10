---
name: scanner-quirks
description: Chronograph CI/scanner quirks - semgrep auto config, ESLint typed lint on .github scripts, local tool setup, hook limits
metadata:
  type: reference
---

- **semgrep `--config auto`** refuses to run with `--metrics=off`; team-gates uses explicit packs (p/javascript, p/typescript, p/react, p/secrets, p/github-actions) with metrics off instead.
- **ESLint typed lint** (`projectService`) errors on any `.mjs`/`.ts` outside the tsconfigs, so `eslint .` breaks on new `.github/scripts/*.mjs`. Write CI scripts as `.js` (covered by the `**/*.js` disableTypeChecked block) and use `process.stdout.write`, not `console`, so a future `no-console` does not trip them.
- **Local tools (macOS, 2026-12):** no actionlint, zizmor, pipx, shellcheck; Docker daemon usually down. Working setup: zizmor + semgrep in a scratchpad venv; actionlint and trivy from `gh release download` with the release checksums file verified.
- **Hooks:** bash commands that mention `~/.claude` are refused (use the Read tool for templates); multi-command git pipelines are refused in worktrees, so run `git ls-remote` one repo per call.
- **Trivy image** pin: same index digest on Docker Hub `aquasec/trivy` and `ghcr.io/aquasecurity/trivy`; cross-check both before bumping (March 2026 trivy release compromise).

Related: [[lint-canary]]
