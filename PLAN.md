# Chronograph: plan (draft for agreement)

Status: **UI direction chosen: C, One line** (2026-12-10). Design and contract next; nothing built yet.
Mockups: https://claude.ai/artifact/Gtu3nXoMkn6MRghugL4j15

## UI: Direction C, One line
- The countdown fills the window over the chosen background photo: label, large digits, a thin progress bar, pause and reset.
- A command bar at the bottom takes name and time together (`tea 4m`, `focus 25`, `1h30`), with a live preview of how it was read. Typing anywhere focuses it.
- All 10 recent timers sit under the command bar as cards (5 × 2 on desktop, 2 columns on phones in a pull-up sheet).
- Settings open as a right-hand panel on desktop and a sheet on phones. Time's up is a full-window alert with Stop and +1 min.
- Accent: moss green; type: Figtree. The final values go into the theme tokens.

## Target platforms
- **Primary: desktop browsers** (current Chrome, Edge, Firefox, Safari), at widths of 1024 px and up. Layout, keyboard shortcuts and the recent-timers panel are designed for this first.
- **Supported: phones and tablets** down to 360 px wide. The same app reflows into one column with 44 px touch targets; no separate mobile build.
- Keyboard: typing any letter or digit focuses the command bar; Enter starts; outside the bar, Space pauses or resumes and Esc stops; Alt+1–0 (Option on Mac) restart a recent timer; `/` focuses the bar.
- Tests run at a desktop size and at a phone size (Playwright projects for both).

## What it does
| # | Requirement | How |
|---|---|---|
| R1 | Quick time entry | One parser accepts `5m`, `1:30`, `90s`, `1h15m`, `tea 4m`; preset chips; keyboard-first (Enter starts, Space pauses, Esc stops) |
| R2 | Sound when the timer ends | Web Audio playback, loops until Stop; audio unlocked on the first user gesture; tab title flashes; optional system notification |
| R3 | Several free sounds | 6–8 sounds, CC0 only (e.g. Kenney audio packs), plus a few tones synthesised in code. Preview and volume in settings |
| R4 | Works offline | Installable PWA; service worker precaches the app, every sound and every background |
| R5 | Last 10 timers | Stored on the device (localStorage), newest first, duplicates merged, one tap to restart, delete one |
| R6 | Selectable background | 6–8 bundled CC0 / public-domain photos (Wikimedia Commons CC0, NASA), resized to WebP, plus a plain option |
| R7 | Light and dark mode | Light / Dark / System, saved; all colours are theme tokens |

Every bundled sound and photo gets an entry in `ASSETS.md` (title, author, source URL, licence). A test fails the build if an asset has no entry.

## Technology
- React 19 and TypeScript (latest stable at scaffold time, strict mode), built with Vite.
- `vite-plugin-pwa` (Workbox) for offline and install.
- Vitest + React Testing Library + `@vitest/coverage-v8`. Coverage thresholds: **100% statements, branches, functions and lines**, enforced in CI. Only generated files (service worker output) and type-only files are excluded, and each exclusion is listed in the config with its reason.
- Playwright for a short end-to-end smoke test (set a timer, it rings, it appears in recents, works offline).
- ESLint + Prettier; no backend, no accounts, no network calls at runtime.

## How the timer stays accurate
The timer stores the end time, not a counter. Each tick recomputes the time left from `Date.now()`, so it stays correct when the tab is in the background or the device sleeps. Time is injected, so tests use fake clocks.

## Modules
- `parseDuration` (text → seconds and label; pure, exhaustively tested)
- `useTimer` (state machine: idle → running → paused → ringing)
- `useRecents` (last 10, persistence, migration-safe storage keys)
- `useSettings` (sound, volume, background, theme)
- `audio` (load, preview, loop, stop)
- UI components for the chosen direction, the settings sheet and the time's-up screen

## Delivery (agent team)
1. **architect**: design, ADRs, and the contract (module interfaces, storage schema, asset manifest). Committed before building.
2. **ux-frontend**: builds the app in its worktree to the contract, with tests to 100%. No backend role is needed.
3. **devsecops**: CI (lint, typecheck, tests, coverage gate, build, `npm audit`), Content-Security-Policy, licence check of assets and dependencies. Review gates the merge.
4. Merge after PASS.

Compliance baseline: OWASP ASVS Level 1 (default proposed; change it in CLAUDE.md if you want another).
