---
name: cross-browser-e2e-fix-review
description: fix/cross-browser-e2e 7b86e75 (2026-12-14) PASS WITH NOTES; WebKit upgrade-insecure-requests route fixture + Firefox audio skip; offline.spec WebKit Info
metadata:
  type: project
---

fix/cross-browser-e2e 7b86e75 vs main 311b019, reviewed 2026-12-14: **PASS WITH NOTES**. Only e2e/fixtures.ts and e2e/audio.spec.ts.

Verified: `localhostUpgrade` auto fixture is a no-op unless browserName==='webkit'; route glob is `${https-of-baseURL-origin}/**` (literal `/` after port, so no `:41730` or `@host` match); rewrite is a prefix replace back to the same http origin, so it can't serve another origin. ACAO `*` only on those test responses. CSP is a build-time meta tag (vite.config.ts cspMeta), untouched; header spread can't drop it. Route fulfilment can't hide `securitypolicyviolation` events (blocking happens before the request). Audio skip is Firefox-only, two unlock UX tests, no security assertion. Scans clean (5/5). Lint + tsc -p tsconfig.node.json clean using the main checkout's node_modules from inside the worktree (node resolves upward, works).

Info (not ASVS-scored, unverified, no WebKit locally): offline.spec allowlist uses `startsWith(http base)`, so on WebKit the upgraded https image requests fail it (fail closed). And `route.fetch` runs from Node, so it may bypass `context.setOffline(true)` and let the WebKit offline reload pass via the network rather than the SW.

**How to apply:** if WebKit offline.spec is later "fixed" by widening the allowlist to https, check it stays same-host; if the baseURL ever becomes https, the fixture would route every same-origin request. Related: [[b5-cross-browser-e2e-review]], [[csp-guard-reporter-review]].

Follow-up fix/webkit-offline-skip f6a1817 (2026-12-14) **PASS**: inline `test.skip(browserName === 'webkit')` in offline.spec and the rotation "works offline" test only. CI runs 49279243795/49280116737 confirm WebKit fails at the first assertion (toast never appears); Firefox passed both; required ci.yml job runs desktop+phone (both Chromium). Info: WebKit now has no SW/offline or offline "nothing leaves the origin" e2e; root cause (upgrade-insecure-requests on sw.js) is inferred, not reproduced. If a later branch un-skips WebKit offline, re-check the Info above (route.fetch vs setOffline, https allowlist).

Follow-up fix/target-size-subpixel 9c48479 (2026-12-14) **PASS**: 44 px checks in 4 e2e specs use `Math.round((box?.x ?? 0) * 100) / 100 >= 44` (Firefox Pin = 43.99998). Slack is 0.005 px (43.995 passes, 43.9949 fails); a null box gives 0 and fails. Same count of 44-checks (11) as main, none left unrounded. Prettier re-wrap in two specs: `git diff -w --word-diff=porcelain` shows only line breaks and a trailing comma. If a later branch widens the rounding (toFixed(0), Math.floor, tolerance > 0.01), raise it against ASVS-free a11y rule (CLAUDE.md 44 px).

Follow-up fix/firefox-sound-check 2a6b164 (2026-12-14) **PASS WITH NOTES**: Firefox skip (same as audio.spec) on the desktop "locked until gesture" test and the iPhone describe in sound-check.spec; the other desktop test (volume 0) still runs on Firefox. Firefox skip list now: audio.spec (all), sound-check (3 iPhone + 1 desktop). Info: no unit test shows an already-shown "locked" line disappearing on locked->ready (SoundCheckNotice.test.tsx:84 covers ready-before-1000ms only); Chromium/WebKit e2e still cover it. Caller's base 13a6c6e was stale (main = e71051c); diff against merge base. WebKit background-rotation "route.fulfill: Fetch response has been disposed" seen on PR #46: noted as harness flake, out of scope.

Follow-up fix/firefox-focus-view-announce fc9689d (2026-12-15) **PASS**: one line in e2e/focus-view.spec.ts, `if (browserName !== 'firefox')` around the "Focus view off" live-region expect only; Esc/timer/focus/second-Esc asserts still run on Firefox; Chromium (required) unchanged. App.test.tsx:549/560 unit-cover the announcement. Scans 5/5 clean. Firefox skip list now adds: focus-view "Focus view off" line.
