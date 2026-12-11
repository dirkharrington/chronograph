---
name: scanner-quirks
description: How to run security checks in chronograph reviews: team scan behaviour, semgrep/zizmor settings, ESLint probing, known lint gaps
metadata:
  type: reference
---

- **Team scan** (`python3 ~/.claude/team/team_hooks.py scan <branch>`), fixed 2026-12-10: each run uses its own temp checkout of the branch's exact SHA, so parallel scans are safe; scanner applicability (lockfile, workflows, Dockerfile, IaC) is read from the scanned branch; osv-scanner runs with `--no-ignore`; a scanner that did not really run (exit 126/127, osv 128, semgrep 2, gitleaks "0 commits scanned") is listed under `failed`, the scan exits 3, and the devsecops check fails. `2>&1` no longer trips bash-guard.
- semgrep `--config auto` default ignores skip tests/ dirs; tests/ is not scanned.
- Trojan Source (bidi) rule `generic.unicode.security.bidi.contains-bidirectional-characters` comes only from local `--config auto`; the CI rulesets (p/javascript p/typescript p/react p/secrets) do NOT include it (verified 2026-12-10 on F3b, literal U+202E in src/storage/keys.test.ts). Neither covers tests/. Proposed: add `--config r/generic.unicode.security.bidi.contains-bidirectional-characters` to team-gates.yml without the tests/ exclusion. If a literal bidi char recurs, make that change rather than noting it again.
- **Semgrep bidi noise**: since F3b main had 2 bidi hits in src/storage/keys.test.ts (literal U+202E). F0c (cbfd8c6, 2026-12-10) replaced them with '\u202E' escapes; semgrep exit 0 on that branch. Until F0c is merged, other branches still show them: pre-existing, only a hit in a *changed* file is new.
- Label normalisation (contract 1.2.0) verified on F1b: strips all \p{Cf}; invisible non-Cf chars (U+3164, U+115F, U+2800, U+034F, lone surrogates) still pass. Raised Info only.
- semgrep `--config auto` exits 2 if combined with `--metrics=off`. CI (team-gates.yml) runs semgrep 1.189.0 (bumped from 1.188.0 on 2026-12-10 to match local) with p/javascript p/typescript p/react p/secrets p/github-actions and metrics off; reproduce that locally for parity.
- zizmor runs offline by default, so online audits (impostor-commit, known-vulnerable-actions, ref-confusion) don't run; pass a GH token to enable them.
- **ESLint typed lint** (`projectService`) errors on any `.mjs`/`.ts` outside the tsconfigs, so `eslint .` breaks on new `.github/scripts/*.mjs`. Write CI scripts as `.js` (covered by the `**/*.js` disableTypeChecked block) and use `process.stdout.write`, not `console`.
- Probe ESLint rules without writing app source: `npx eslint --stdin --stdin-filename <EXISTING src file path> < probe.txt`. A new .ts path fails with "not found by the project service"; .js/.jsx paths work with any name.
- Node 25 runs .ts directly, so a copy of the hand-written JSON-Schema checker from tests/assets/assets.test.ts can be probed in the scratchpad.
- **Local tools (macOS, 2026-12-10):** gitleaks, osv-scanner, trivy via Homebrew; semgrep and zizmor via pipx. No actionlint or shellcheck; Docker daemon usually down.
- **Trivy image** pin: same index digest on Docker Hub `aquasec/trivy` and `ghcr.io/aquasecurity/trivy`; cross-check both before bumping (March 2026 trivy release compromise).
- Lint gaps: F0c (cbfd8c6, 2026-12-10) closed the F0b list: JSX srcDoc (any case), setAttribute/setAttributeNS via dot, bracket or template method name with literal or template attr names, optional chaining, document.write/writeln on document, X.document, X['document']. ajv banned by no-restricted-imports in all non-test .ts/.tsx/.js/.jsx (incl. vite/vitest/playwright config, eslint.config.js); src block repeats it because flat config replaces, not merges, rule options. `--print-config` diff vs main: only no-restricted-syntax/-imports changed, no rule dropped. Still missed (Low, deliberate evasion only): TS wrappers `(document as Document).write`, `document!.write`, `'onclick' as string`; `.call`/`.bind`/aliases (`const d = document`); concatenated or `${}`-first names; setAttributeNode/createAttribute; Reflect.set/Object.assign(el,{innerHTML}); spread `{...{srcDoc}}`/createElement('iframe',{srcDoc}); dynamic `import('ajv')` (no-restricted-imports ignores import()). Planned CSP (design s.8) has no unsafe-eval, so runtime ajv fails anyway. .mjs/.cjs fail lint outright (project service). Probe harness: an ESLint-API script that calls lintText per snippet with filePath = existing src file; much faster than --stdin per case.
- zsh shell gotcha: `git show $B:src/x.ts` applies the `:s` history modifier to `$B`; write `"${B}:src/x.ts"`.
- Bidi semgrep hits in src/storage/keys.test.ts:162,292 are pre-existing (F3b), not a recurrence; triage as known unless a diff touches them.
- The src/test import ban covers .ts/.tsx/.js/.jsx since F0b.

Related: [[lint-canary]]
