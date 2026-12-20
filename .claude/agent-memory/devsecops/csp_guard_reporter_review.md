---
name: csp-guard-reporter-review
description: feat/csp-guard-reporter 2a4942d + 84c4f79 (2026-12-13) PASS WITH NOTES; runtime csp-guard annotation + reporter; forge/wiring/scope probes, residual lint bypasses
metadata:
  type: project
---

feat/csp-guard-reporter (base main db6d860). Runtime control behind the F21 import ban: fixtures.ts pushes annotation `{type:'csp-guard',description:'active'}` after exposeBinding+addInitScript; e2e/reporters/csp-guard-reporter.ts fails onEnd for ran, non-skipped tests without it. ASVS 14.4.3 (evidence for the CSP gate, design 10).

**2a4942d PASS WITH NOTES**, four Lows: forgeable annotation; `--reporter=list` drops the reporter; browser.newContext unguarded but annotated; spawnSync npx without --no-install. Info: fixed tmpdir outputDir. onEnd throw fails the run (fails closed).

**84c4f79 PASS WITH NOTES** (delta). Closed: wiring (assert testInfo.config.reporter has the path; fails under `--reporter=list`, passes with `--reporter=list,<reporter>`; CI runs the full suite so it executes); npx --no-install (unknown pkg exits 1); mkdtemp outputDir via NEGATIVE_CONTROL_OUTPUT. `page.context().newPage()` verified guarded (violation fails the test).
Residual Lows (lint-clean, runtime-green, confirmed in harness):
- Forge: `import { GUARD_ANNOTATION } from './reporters/csp-guard-reporter'` + push; csp override via var object `g.extend(fx)`, spread `{...{csp}}`, `g['extend']`, `[k]` computed var. Fix: ban `.extend` in e2e/** except fixtures.ts (no spec uses it; only a11y uses test.use) and ban importing `**/reporters/**` from specs.
- Scope: `({ browser: b }) => b.newPage()`, `context.browser()!.newContext()`, `playwright.chromium.launch()`, `browserType.launchPersistentContext`. Fix: ban destructuring browser/browserType/playwright fixtures and `.browser()` calls in e2e specs (none use them).
- Info: mkdtemp dirs are never removed.
- Info: my 2a4942d memory was written into the worktree (untracked file + modified MEMORY.md there); write memory to the main repo path only.

**ba1aa21 PASS WITH NOTES** (delta: broad bans on `.extend` member access, ObjectPattern keys browser/browserType/playwright/chromium/firefox/webkit, `.browser()` calls, `.chromium/.firefox/.webkit` access, `playwright`/`playwright-core` imports, `**/reporters/**` imports; rmSync in finally closes the mkdtemp Info). Every 84c4f79 probe is now banned. Both Lows narrowed, not closed (lint-clean, runtime-green):
- Forge: `await import('./reporters/csp-guard-reporter')` (no-restricted-imports ignores import()) + `const { extend } = test; extend.call(test, { csp: ... })`. The destructured override alone is caught by the reporter; the chain with the forged annotation passes, while the control (guarded page) fails. Fix: ImportExpression selector for reporters sources; `ObjectPattern > Property[key.name='extend']`.
- Scope: `import { chromium } from '@playwright/test'` (or `playwright/test`, aliased `webkit as w`) then `.launch()`. importNames bans only test/default and the `@playwright/test` types re-export playwright-core. Also `import('playwright-core')`, `require('playwright-core')`, `playwright-core/index`: the playwrightSource regex leaves out -core. Fix: add chromium/firefox/webkit/_electron/_android to importNames; regex `playwright(-core)?`; pattern `playwright-core/**`.
- Accepted as out of scope for lint (caller, 2026-12-13): eval, string-built requires, Function. I also treat `context.browser` read without calling it and then `.call`, and `(context as any)._browser`, as known limits.

Harness: /private/tmp/claude-502/s/605663917683/scratchpad/cspr/app (fixtures+reporter copied, node_modules symlinked to worktree, no webServer). Violation: page.route to http://probe.test/ with CSP **header** `img-src 'none'` + `<img>` (meta CSP via setContent fired nothing). Lint probes: scratchpad/cspr3/lintprobe.mjs (superset of cspr2, 37 probes) run with cwd = worktree; filePath must be a tsconfig-covered file (e2e/shell.spec.ts) or typed lint gives a parse error.

**Why:** later reviews of e2e guard changes build on these probe results.
**How to apply:** at re-review, rerun both harnesses; the residuals above are the expected next asks. Related: [[f21-e2e-review]].

<!-- merged from agent-a6ab6f43320fc06dd -->
description: feat/csp-guard-reporter 2a4942d (2026-12-13) PASS WITH NOTES; runtime csp-guard annotation + reporter; forge/wiring/scope probes and fixes
feat/csp-guard-reporter at 2a4942d (base main db6d860) reviewed 2026-12-13: PASS WITH NOTES. It closes the recurring F21 import-ban Low with a runtime control: fixtures.ts pushes annotation `{type:'csp-guard',description:'active'}` after exposeBinding+addInitScript; e2e/reporters/csp-guard-reporter.ts fails onEnd for ran, non-skipped tests without it. Scan: gitleaks/semgrep/trivy/zizmor 0, osv 4 Medium dev (accepted).
Probe harness: /private/tmp/claude-502/s/605663917683/scratchpad/cspr/app (copied fixtures+reporter, node_modules symlinked, own config with no webServer). Violation page: page.route to http://probe.test/ with a CSP **header** `img-src 'none'` + `<img>`. Note: page.setContent with a meta CSP produced NO caught violation, so use route+header for probes.
Results:
- Caught: computed `import('@playwright/'+'test')`; a fixtures-test `.extend` that overrides `csp` without calling base.
- Forgeable (Low, deliberate only, ASVS 14.4.3): testInfo.annotations.push, static `{ annotation }` details, test.info().annotations.push. Lint-clean route: extend fixtures' test, override `csp` and push the annotation yourself (violation unseen, exit 0). No nonce can fix it (worker code can read anything fixtures knows). Proposed: no-restricted-syntax in e2e/** (ignores fixtures.ts) for the literal 'csp-guard' and for a `csp` key in extend()/use().
- Wiring (Low): `--reporter=list` on the CLI drops the reporter (exit 0); removing it from playwright.config.ts fails nothing, as the negative control has its own config. Fix verified: assert `testInfo.config.reporter` contains a path ending `/e2e/reporters/csp-guard-reporter.ts`. It fails under --reporter and passes with --add-reporter.
- Scope (Low): browser.newContext() inside a guarded test is unguarded but still annotated. No current spec does this.
- onEnd throw: the Multiplexer _wrapAsync sets hasReporterErrors, so the run fails (exit 1). The control fails closed. PW_TEST_REPORTER only appends a reporter.
- Nested run: spawnSync('npx') lacks --no-install (Low, 10.3.2). outputDir is a fixed tmpdir path; 4 concurrent runs did not collide (Info). No port, and the worktree stays clean.
**Why:** this is the runtime evidence for the CSP gate (design 10, ASVS 14.4.3). Later reviews will build on it.
**How to apply:** at re-review, rerun the harness and check the wiring assertion and lint literal ban. Related: [[f21-e2e-review]].
