# ADR 0004: Offline strategy (vite-plugin-pwa generateSW, precache everything, prompt to update)

- Status: Proposed
- Date: 2026-12-10

## Context

R4: the app must install and work fully offline, including every sound, every background and the font. There is no API, so
everything the app ever fetches is a same-origin static file produced by the build. A service worker also controls updates,
and a careless update strategy could reload the page while a timer is ringing.

## Options

1. **`generateSW`** (Workbox generates the SW from config). Precache list built from the Vite output. No custom SW code.
2. **`injectManifest`** (hand-written `sw.ts` with Workbox modules). Allows a `notificationclick` handler and custom routing,
   but that code is ours, must reach 100% coverage and needs a SW test harness.
3. **Hand-written SW without Workbox.** Revisioning and cache clean-up become ours. Rejected.
4. **No SW (HTTP cache only).** Not installable, not reliably offline. Rejected.

Update modes: `autoUpdate` (new SW takes over and reloads) or `prompt` (user chooses).

## Decision

- vite-plugin-pwa with **`strategies: 'generateSW'`**, **`registerType: 'prompt'`**, **`injectRegister: false`** (no inline
  registration script, which keeps the CSP strict). Registration goes through `virtual:pwa-register/react` in `usePwaStatus`.
- `workbox.globPatterns: ['**/*.{html,js,css,webp,mp3,woff2,svg,png,ico,webmanifest}']`, `navigateFallback: 'index.html'`,
  `cleanupOutdatedCaches: true`, **no `runtimeCaching`** (nothing remote), `maximumFileSizeToCacheInBytes: 600_000`.
- Precache budget: **5 MB total**. Per-file budgets live in `contracts/assets.schema.json` (`bytes` maxima) and are checked by
  the asset test. CI fails the build if `dist/` precache entries exceed 5 MB (devsecops task D2 adds the check).
- Updates: on `needRefresh` the UI shows a non-modal "New version ready · Reload" toast. It's never shown while `ringing`.
  Clicking it calls `updateServiceWorker(true)`. The active timer survives the reload (ADR 0002/0003).
  **Amended 2026-12-11 (contract 1.8.0, F19 review):** the toast shows only while the timer is **idle** (not while
  running, paused or ringing), because a reloaded document starts with audio locked and the next ring would be silent
  until the user interacts. Reload reloads **only the tab where it was clicked**: `usePwaStatus` passes `onNeedReload`
  to `useRegisterSW`, since the plugin's prompt mode otherwise reloads every tab that saw the waiting worker when the
  new worker takes control. `registerType` stays `'prompt'`; `autoUpdate` remains rejected (design 3.10).
- `onOfflineReady` shows a one-time "Ready to work offline" toast.
- Notifications: shown from the page with `new Notification(...)`, whose `onclick` focuses the window. Where the constructor
  throws (Android Chrome), fall back to `registration.showNotification(...)` without a click handler. This keeps us on
  `generateSW`.
- Web app manifest: `name: "Chronograph"`, `short_name: "Chronograph"`, `display: "standalone"`, `start_url: "/"`, `scope: "/"`,
  theme/background colours from the light tokens, icons 192/512 plus maskable 512 (original artwork, listed in ASSETS.md).
  **Amended 2026-12-11 (Q2, ADR 0005):** `id`, `start_url` and `scope` all equal the build-time base (`/chronograph/` by
  default, from `CHRONOGRAPH_BASE`); icon `src` values are relative (`icons/icon-192.png`), so they follow the base; the
  SW is registered at `${base}sw.js` with scope `base` (design 6.1).
- The SW is disabled in `vite dev`. E2E runs against `vite preview` of the production build, so the real SW is tested.

## Consequences

- No custom SW code, so nothing to exclude from coverage beyond the generated `sw.js` / `workbox-*.js` (listed in the Vitest
  config as "generated").
- First visit downloads the whole precache (5 MB at most). That's acceptable for desktop and spelled out for phones.
- On Android, clicking a notification doesn't focus the app. Accepted (phones are secondary). Switching to `injectManifest`
  later is contained in the plugin config plus one new file.
- ~~The base path depends on hosting (open question Q2).~~ Settled by ADR 0005 (GitHub Pages, base `/chronograph/` by
  default). Pages' `Cache-Control: max-age=600` doesn't delay SW updates, and no `404.html` is needed (design 6.2).
