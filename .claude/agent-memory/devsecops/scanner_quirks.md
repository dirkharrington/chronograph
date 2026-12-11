---
name: scanner-quirks
description: How to run security checks in chronograph reviews: team scan behaviour, semgrep/zizmor settings, ESLint probing, known lint gaps
metadata:
  type: reference
---

- **Team scan** (`python3 ~/.claude/team/team_hooks.py scan <branch>`), fixed 2026-12-10: each run uses its own temp checkout of the branch's exact SHA, so parallel scans are safe; scanner applicability (lockfile, workflows, Dockerfile, IaC) is read from the scanned branch; osv-scanner runs with `--no-ignore`; a scanner that did not really run (exit 126/127, osv 128, semgrep 2, gitleaks "0 commits scanned") is listed under `failed`, the scan exits 3, and the devsecops check fails. `2>&1` no longer trips bash-guard.
- semgrep `--config auto` default ignores skip tests/ dirs; tests/ is not scanned.
- Trojan Source (bidi) rule `generic.unicode.security.bidi.contains-bidirectional-characters` comes only from local `--config auto`; the CI rulesets (p/javascript p/typescript p/react p/secrets) do NOT include it (verified 2026-12-10 on F3b, literal U+202E in src/storage/keys.test.ts). Neither covers tests/. Proposed: add `--config r/generic.unicode.security.bidi.contains-bidirectional-characters` to team-gates.yml without the tests/ exclusion. If a literal bidi char recurs, make that change rather than noting it again.
- **Expected semgrep exit 1 on every branch** (since F3b): 2 bidi hits in src/storage/keys.test.ts lines ~162/292 (intentional U+202E test data, on main). Triage as pre-existing; only a bidi hit in a *changed* file is new. Fix to stop the noise: write them as '\u202e' escapes (owner: whoever owns src/storage).
- Label normalisation (contract 1.2.0) verified on F1b: strips all \p{Cf}; invisible non-Cf chars (U+3164, U+115F, U+2800, U+034F, lone surrogates) still pass. Raised Info only.
- semgrep `--config auto` exits 2 if combined with `--metrics=off`. CI (team-gates.yml) runs semgrep 1.189.0 (bumped from 1.188.0 on 2026-12-10 to match local) with p/javascript p/typescript p/react p/secrets p/github-actions and metrics off; reproduce that locally for parity.
- zizmor runs offline by default, so online audits (impostor-commit, known-vulnerable-actions, ref-confusion) don't run; pass a GH token to enable them.
- **ESLint typed lint** (`projectService`) errors on any `.mjs`/`.ts` outside the tsconfigs, so `eslint .` breaks on new `.github/scripts/*.mjs`. Write CI scripts as `.js` (covered by the `**/*.js` disableTypeChecked block) and use `process.stdout.write`, not `console`.
- Probe ESLint rules without writing app source: `npx eslint --stdin --stdin-filename <EXISTING src file path> < probe.txt`. A new .ts path fails with "not found by the project service"; .js/.jsx paths work with any name.
- Node 25 runs .ts directly, so a copy of the hand-written JSON-Schema checker from tests/assets/assets.test.ts can be probed in the scratchpad.
- **Local tools (macOS, 2026-12-10):** gitleaks, osv-scanner, trivy via Homebrew; semgrep and zizmor via pipx. No actionlint or shellcheck; Docker daemon usually down.
- **Trivy image** pin: same index digest on Docker Hub `aquasec/trivy` and `ghcr.io/aquasecurity/trivy`; cross-check both before bumping (March 2026 trivy release compromise).
- Lint gaps after F0b (b39dac0, 2026-12-10; Low, not yet accepted): F0b bans setHTMLUnsafe/parseHTMLUnsafe (bracket, template-literal and destructured access are caught) and `setAttribute('srcdoc'|'on*')` with a plain string literal only. Still missed: JSX `<iframe srcDoc={x}>` (the idiomatic React path), `el['setAttribute'](...)`, a template-literal name, `setAttributeNS`, dynamic names, `Reflect.set`/`Object.assign(el,{innerHTML})`, `document['write']`, `window.document.write`. Selectors that close the first four, verified with `--rule`: `JSXAttribute[name.name=/^srcdoc$/i]`; `CallExpression[callee.property.value=/^setAttribute$/][arguments.0.value=/^(srcdoc|on.*)$/i]`; `CallExpression[callee.property.name="setAttribute"] > TemplateLiteral.arguments:first-child[quasis.0.value.raw=/^(srcdoc|on)/i]`; `CallExpression[callee.property.name="setAttributeNS"][arguments.1.value=/^(srcdoc|on.*)$/i]`. If this recurs, add them to eslint.config.js plus rows in tests/lint/security-rules.test.ts rather than another note.
- zsh shell gotcha: `git show $B:src/x.ts` applies the `:s` history modifier to `$B`; write `"${B}:src/x.ts"`.
- Bidi semgrep hits in src/storage/keys.test.ts:162,292 are pre-existing (F3b), not a recurrence; triage as known unless a diff touches them.
- The src/test import ban covers .ts/.tsx/.js/.jsx since F0b.

Related: [[lint-canary]]
