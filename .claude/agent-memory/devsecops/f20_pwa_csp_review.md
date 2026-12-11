---
name: f20-pwa-csp-review
description: F20 PWA + CSP reviewed at d238378 (2026-12-11, PASS WITH NOTES); lockfile/audit evidence, dist checks, two-tab reload probe, GitHub Pages carry-overs
metadata:
  type: project
---

F20 review (head d238378, 2026-12-11): PASS WITH NOTES. Scan: gitleaks, semgrep, trivy, zizmor 0; osv 4 Medium (dev).

Verified:
- Lockfile: 432 -> 630 entries, 198 added, 0 removed, 0 changed (version/resolved/integrity/dev flags), so the -721 lines are re-sorting only. All resolved URLs registry.npmjs.org, all sha512, no hasInstallScript (CI `npm ci --ignore-scripts` comment still true). `npm audit signatures`: 554 verified, 198 attestations. Prod deps still only react, react-dom, scheduler. Extraneous @emnapi/runtime, @img/sharp-wasm32, tslib in node_modules exist on main too (local only).
- 4 moderate = glob 11.1.0 (GHSA-3g3m-2fjr-6pw4, GHSA-c6wh-w8c3-cv3g), minimatch 10.2.6 (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4), reported up the chain as workbox-build and vite-plugin-pwa. Build-time only, patterns and cwd are ours, nothing ships; `npm audit --omit=dev` 0. npm's "fix" is a downgrade to vite-plugin-pwa 1.1.0: do not take it. Not yet user-accepted.
- workbox-build 7.4.1 depends on @trickfilm400/rollup-plugin-off-main-thread@3.0.0-pre1 (fork, prerelease); its AMD loader ships in dist/sw.js (relative same-origin importScripts only).
- dist: CSP meta first in head (charset at byte 425, under 1024); no inline script/style; no eval/new Function in sw.js, workbox-*.js, workbox-window chunk; no .map; no data: URLs. Precache 28 entries but 4 are duplicates (3 icons + manifest via manifest icons), 24 in cache, no conflict error.
- Chromium probe on vite preview of the build: 0 securitypolicyviolation, SW scope /, offline toast shown.
- Two-tab probe (python http.server, swap sw.js to v2, reg.update() in both tabs): Reload in A reloads A only; B stays, keeps its toast, its Reload then reloads B directly. Matches design 3.10.
- .d.ts edit justified: needed for the onNeedReload option; narrower than the plugin's RegisterSWOptions (keeps onRegisteredSW polling out). Architect should add it to the F20 row files.

GitHub Pages carry-overs (user chose Pages 2026-12-11; architect reworking design): built code registers `/sw.js` scope `/`, manifest start_url/scope `/`, icon srcs `/icons/...` all absolute; shared `<user>.github.io` origin means CSP 'self', localStorage and SW root scope are shared with every other Pages project of that account (custom domain avoids it); no custom headers, so T8 (frame-ancestors, XFO) and nosniff/Referrer-Policy need meta or accepted risk.

Pages rework re-review (head 3ab1840, 2026-12-11): PASS WITH NOTES. Scan same as before (osv 4 Medium = the user-accepted advisories in docs/security/accepted-risks.md, with T16 accepted too).
- resolveBase regex probed with node on config/base.ts: rejects newline/CR (JS `$` has no m flag), %-encoding, backslash, quotes, `<`, `;`, non-ASCII, NUL, dot segments, `//`. Accepts `/a../` and `/A/` (not dot segments; harmless). No HTML/CSP sink is possible, and the base never enters the CSP string. Residual Info: `vite build --base=...` on the CLI bypasses resolveBase (the deploy workflow owns the command).
- Builds at default and at CHRONOGRAPH_BASE=/: 24 unique precache entries each; every dist file except sw.js and workbox-*.js is precached (globIgnores drops nothing, the plugin re-adds the manifest).
- Scope probe (python http.server site with /chronograph/, /other/, /chronograph-x/): at /chronograph/ the SW does not answer the siblings and does answer deep links in scope; offline works. At base `/` on a shared origin the SW serves Chronograph's index.html for /other/ even online. So `/` is safe only on a dedicated origin (custom domain), NOT on a github.io user site, which design 6.1 currently allows. Raised Low to the architect.
- Branch at 3ab1840 had merged 810ce30 but not main's later 10d7dcc and 5db2bf7.

**Why:** F20 rework for Pages and D2 (my build-output gate) depend on these facts.
**How to apply:** at F20 re-review, rerun the lockfile diff script and the two-tab probe against the new base path; check manifest/icon URLs follow base and the SW scope is the base path. D2 should count unique precache URLs. Related: [[app-assembly-review]] [[open-security-notes]] [[scanner-quirks]]
