---
name: lint-mjs-extension-review
description: D2 lint review (1fa5fa3) and fix re-review (558e0bc) - .mts/.cts/.cjs now get security, ajv and test-helper bans; config-diff and probe harness
metadata:
  type: project
---

Branch worktree-agent-a8a811ccac15cd011 (head 1fa5fa3, 2026-12-11), ux-frontend: PASS WITH NOTES.
- Added `mjs` to the security, ajv-ban, src test-ban and disableTypeChecked blocks. This replaces D2's nested `.github/scripts/eslint.config.js` (which also set `no-console: 'error'` outright; root allows console.error).
- Verified: computed config identical for all 119 tracked lintable files (main vs branch). `--print-config` differs only in `tsconfigRootDir` when run from the worktree, because it is set from import.meta.dirname. Normalise that path before you compare.
- `src/x.test.mjs` still gets the ajv and test-package bans, because the test ignores list only ts/tsx/js/jsx. Stricter, so it fails closed.
- **Open, Low, pre-existing (owner ux-frontend):** `.mts`/`.cts` under src/ or tests/ are in the TS project, so they lint, but no security block applies. A well-typed probe that used innerHTML, eval and document.write got 0 messages. They are also outside the Vitest coverage include (`src/**/*.{ts,tsx}`). `.cjs` and `.mts` outside the tsconfigs fail closed with a fatal parse error. Fix: add `cjs,mts,cts` to the block globs, plus a test that loops over extensions. **CLOSED at 558e0bc (2026-12-11, PASS):** all 4 blocks now list `js,jsx,mjs,cjs,ts,tsx,mts,cts`, non-TS block `{js,jsx,mjs,cjs}`. Probe: src/ and tests/ x.mts/x.cts and src/x.cjs each report no-restricted-properties, no-eval and no-restricted-syntax (main: 0 messages, and .cjs fatal). ajv and vitest imports are banned in src y.mts/y.cts/y.cjs. `require('ajv')` in .cjs is caught by @typescript-eslint/no-require-imports, because .cjs resolves to sourceType module (fails closed). A .cts outside the tsconfigs (scripts/) is still a fatal parse error (fails closed). Config hashes are identical for all 119 tracked files. `src/x.test.mts` now gets the production bans, because the test ignores list ts/tsx/js/jsx only, so it fails closed. The test checks only the resolved config for ts/tsx/mts/cts, which is acceptable: the risk is a silent glob miss, and a parse failure is fatal. Info (.mts/.cts outside the Vitest coverage and test include) CLOSED at 13356f8: decoy probe measured.
- Heads-up for the D2 review: `.github/scripts/fixtures/**/{app,sw}.js` get linted by the root config.

Harness: `git archive <ref> | tar -x` into scratch dirs that symlink the main node_modules. Then run an ESLint API script that hashes calculateConfigForFile for each tracked file, with the dir replaced by ROOT. Probe files are created in the scratch copies, never in the repo. A worktree's node_modules can be mid-install (a transient "Cannot find package" error), so retry.

Related: [[scanner-quirks]], [[open-security-notes]]
