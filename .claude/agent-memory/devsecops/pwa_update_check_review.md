---
name: pwa-update-check-review
description: fix/pwa-update-check bc95321 (2026-12-14) PASS WITH NOTES; registration.update() watcher, plugin useState-initializer registration, dev StrictMode leak Info
metadata:
  type: project
---

fix/pwa-update-check at bc95321 vs b6a5fa8 (2026-12-14): PASS WITH NOTES. Scan: all 5 ran, 0 findings (osv 4 accepted GHSAs filtered).

Verified:
- Only src/pwa files changed; no index.html/vite.config/package.json, so no CSP or dependency change.
- update() fetches only the registration's own same-origin script (plus same-origin workbox importScripts), so the "no runtime network calls" rule holds in spirit.
- registerType 'prompt', injectRegister false; update() only finds a waiting worker. Skip-waiting is sent only by the idle-only toast's Reload; other tabs only set `controlling` (F19/F20 behaviour unchanged).
- .d.ts `onRegisteredSW` matches vite-plugin-pwa types/index.d.ts:25 exactly; plugin calls it once after wb.register() resolves.
- Cleanup: interval and three listeners removed; `closed` ref covers registration-after-unmount; tests cover both.

Info (no owner action needed):
- No min-interval throttle: each tab focus = one sw.js fetch; bfcache restore fires pageshow + visibilitychange (2 calls), coalesced by the SW job queue while pending.
- vite-plugin-pwa's useRegisterSW calls registerSW inside a useState initializer; React dev StrictMode double-invokes initializers, so in dev two watchers can start and the first leaks (stop.current overwritten). Fix if wanted: call stop.current?.() before assigning. Prod unaffected.

**Why:** update flow is tied to the "no reload during running/ringing timer" availability goal.
**How to apply:** if a later change adds skipWaiting/clientsClaim, autoUpdate, or a cross-origin SW URL, re-review against this. Related: [[f20-pwa-csp-review]] [[app-assembly-review]]
