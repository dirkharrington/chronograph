---
name: f21-e2e-review
description: F21 E2E suite 9862e5c PASS WITH NOTES (2026-12-11); setContent framer makes SW checks vacuous (not a secure context), CSP guard probe results, open Lows
metadata:
  type: project
---

F21 (ux-frontend, head 9862e5c, base 40629db) reviewed 2026-12-11: PASS WITH NOTES. Scan: gitleaks, semgrep, trivy, zizmor 0; osv 4 Medium (accepted dev advisories). Only non-ASCII added is U+00B7.

Probe results (Playwright 1.65.2 library run from the scratchpad with a node http server, not in the worktree):
- CSP guard (exposeBinding + addInitScript, document listener) reports violations in the top page, a same-origin iframe, a cross-site OOPIF, a sandbox="allow-scripts" opaque frame and a 2-level nested frame.
- It CAN be silenced: page script `window.addEventListener('securitypolicyviolation', e => e.stopImmediatePropagation(), true)` hides every later violation. Fix: listen on window in the capture phase from the init script (it registers first), and record a miss instead of dropping when `__reportCsp` is absent. Page-scoped, so popups are not covered (use context.exposeBinding/addInitScript).
- e2e/shell.spec.ts (from F20) still imports test from @playwright/test, so it has no CSP guard.
- **Medium:** with `page.setContent` the top is an opaque about:blank, so the framed app is NOT a secure context: `navigator.serviceWorker` is undefined, and a page that calls register() makes no sw.js request and starts no worker. The "no SW request / serviceWorkers() empty" checks in framed.spec pass even with no guard. Framers that do give a secure context (sw.js requested, 1 worker): a same-origin host page served with page.route at `${baseURL}__host.html` (works with default launch args), or https://framer.test or http://127.0.0.1 routed hosts, but only with `--disable-features=LocalNetworkAccessChecks`. Add a positive control in the frame (`isSecureContext === true`). The same-origin framer is also the realistic Pages threat (sibling github.io project). The design 10 / PLAN F21 row prescribe setContent, so the architect must amend them too. A sandboxed opaque-origin frame can never register a SW, so that variant only proves the notice renders.
- Context 'request' events DO include the sw.js fetch at registration (negative control OK).
- ACAO * shim on page.route in the sandbox test matches GitHub Pages, is test-only, and can't hide a security issue: without it the frame is blank, which fails safe.
- Offline sound-preview check is a denylist (fetch/xhr/media plus audio extensions) on page only, checked right after the click; misses script/other/ping. Low; CSP connect-src 'self' plus the guard bound the impact.
- Seeds match storage.schema 1.9.0 ActiveTimerV1/RunningState; drift fails loudly (expected state never appears).
- clock.resume() before axe runs after the state assertions; it only lets the axe snapshot drift (Info; setFixedTime is an option). reducedMotion: only the decorative .ring pulse and the photo fade-in go unaudited; no photo background is axe-audited (contrast over images is "incomplete", not violations).

**Why:** F21 is the evidence for the T8/ASVS 14.4.7 frame guard and the design-10 CSP gate. Later reviews will rely on it.
**How to apply:** at re-review, check the framer is a secure context and the shell spec uses fixtures. Main moved to 7e3beae (lint config changes), so rerun lint on the merge result. Related: [[frame-guard-review]], [[f20-pwa-csp-review]].
