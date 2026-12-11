---
name: frame-guard-review
description: F20b frame guard (T8, ASVS 14.4.7) abd0947 PASS WITH NOTES; probe harness, href choice, sandbox/Pages CORS behaviour, notes for F21
metadata:
  type: project
---

F20b frame guard reviewed at abd0947 (2026-12-11): PASS WITH NOTES.

Probe results (Playwright against `vite preview` of a scratch build):
- Plain, nested, and `<object>` embeds all show `framed-notice`. No SW requests come from the frame. A third-party frame is not SW-controlled even after a top-level install (storage partitioning).
- href = `new URL(BASE_URL, location.origin)`. This is correct and better than the contract's `window.location.href`, because it drops the framer's `?q#frag` (the popup opened on the clean base). `location.origin` is the real origin even in an opaque sandbox, but `self.origin` is "null". Don't let anyone switch it to `window.origin`.
- sandbox="allow-scripts" without allow-same-origin: locally the page is blank, because the `crossorigin` module request from the null origin fails CORS. GitHub Pages sends ACAO *, so emulate it with route+fetch+header. With that, the notice renders. With allow-popups, the link opens a sandboxed top-level app (opaque origin, "Not saving" chip). This is not new, since any site can get the same result with its own sandboxed iframe plus window.open.
- `window.self` is [Replaceable] and `top` is [LegacyUnforgeable]. Only same-origin script could shadow `self`, which falls under T16 (accepted).

Open notes from this review:
- architect: amend contract modules.md composition and design 3.12 to the base-URL href.
- F21: add a sandboxed variant and a "no sw.js request from frame" assertion.

Probe quirk: headless Chromium blocks a localhost framer loading a 127.0.0.1 app (ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS). Launch with `--disable-features=LocalNetworkAccessChecks`. In a context 'request' handler, `r.frame()` throws for SW requests.

**Why:** these are the T8 compensating control's edges that will come up again in F21 and D7b.
**How to apply:** reuse when reviewing F21's framed spec or any change to main.tsx bootstrap order. Related: [[f20-pwa-csp-review]], [[app-assembly-review]].
