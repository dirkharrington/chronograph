# ADR 0011: Show countdown progress with bundled static tab icons, not a drawn favicon

- Status: Accepted (user decision 2026-12-17, backlog B6 open question 1; contract 1.20.0)
- Date: 2026-12-17

## Context

B6 wants the tab icon to show time left while a timer runs, an alert state while it rings, and the installed app's
badge to show minutes left. The usual way is to draw the icon on a `<canvas>` and set the favicon to a `blob:` or
`data:` URL. The CSP (`vite.config.ts`, design 8) has `img-src 'self'`, so that needs `img-src 'self' blob:` (or
`data:`), a widening every later feature would inherit. The app makes no runtime network calls and precaches every
file (ADR 0004).

## Options

1. **Canvas favicon** with `img-src 'self' blob:`. Any ring resolution and any colour at run time. Widens the CSP,
   needs canvas code and its tests, and the drawn colours must still match the tokens.
2. **Bundled static SVGs** (chosen): the existing idle icon, eight progress-ring steps (eighths of the segment left)
   and one alert icon in `public/icons/`, swapped by changing the `<link rel="icon">` href. Same-origin and
   precached, so no CSP change and no network use. Resolution is limited to eighths.
3. **Title only** (today's title flasher). No icon change at all; does not meet B6.

## Decision

Option 2. Nine new SVG files (`favicon-progress-1.svg` to `favicon-progress-8.svg`, `favicon-alert.svg`), each with a
`prefers-color-scheme` media query inside the SVG whose colours equal the theme tokens (`--color-accent` /
`--color-on-accent`, `--color-danger` / `--color-on-danger`, light and dark), a test keeping them equal. The Badging API
(`navigator.setAppBadge`) is feature-detected and needs no CSP directive. Module: `src/alerts/tabIndicator.ts`
(contract 1.20.0, design 3.16).

## Consequences

- CSP stays exactly as it is; `docs/security/csp.md` is unchanged.
- The ring moves in eighths, updated at most every 10 s; a 24 h timer changes step every 3 h. Accepted: the badge gives
  minutes.
- The SVG media query follows the browser's colour scheme, not the app's theme setting, which is right for browser
  chrome. Browsers that ignore SVG favicons (older Safari) keep the bundled default; nothing breaks.
- Nine more manifest entries and ASSETS.md rows (original, CC0-1.0); `assets.schema.json` icons `maxItems` 8 -> 16.
- Reversing: delete the module, its one line in `createBrowserServices`, and the nine files with their entries. A later
  move to a canvas favicon needs a new ADR and the CSP change recorded in `docs/security/`.

## Amendment (2026-12-17, user decision)

CI's SVG allowlist (`.github/scripts/check-dist.mjs`) has no `<style>`, `class`, `pathLength`, `stroke-dasharray` or
`transform`, so the icons are drawn with only the allowed `rect`, `path` and `circle` attributes, like `favicon.svg`.
Progress N is one stroked arc path covering N eighths of the ring, clockwise from 12 o'clock. Colours are the fixed
light-theme pair (`--color-accent` / `--color-on-accent`, `--color-danger` / `--color-on-danger`): a solid tile reads on
light and dark browser chrome, so the icons no longer switch with `prefers-color-scheme`. The allowlist is unchanged.

## Amendment 2 (2026-12-17, user decision): follow the progress direction

The icon now follows the progress-bar direction setting (B20) instead of always showing time left. With "drain" it
shows the eighths left, as before; with "fill" (the default) it shows the eighths elapsed, starting from a new
`favicon-progress-0.svg` (the tile with a dot at 12 o'clock) and filling clockwise. Both directions change step at the
same moments, and the app badge shows minutes left in both. Changing the setting redraws the icon at once (contract
1.21.0).
