# Chronograph

A friendly timer for the desktop. Type a name and a time, press Enter, and it rings when time is up. It works offline,
keeps your last 10 timers for one-click reuse, and needs no account.

**Try it:** https://dirkharrington.github.io/chronograph/

![Chronograph on a desktop in the dark theme: a "focus" timer counting down from 25 minutes over a Milky Way background, with the command bar and four recent timers below](docs/images/chronograph-desktop-dark.jpg)

## Features

- **Quick entry.** One command bar takes a name and a duration together: `tea 4m`, `focus 25`, `1:30`, `90s`, `1h30`,
  `1h 15m`. A live preview shows how your input was read before you start.
- **Rings on time.** A sound loops until you stop it, the tab title flashes, and an optional system notification
  appears. The countdown stays accurate when the tab is in the background, after sleep and across reloads.
- **7 alarm sounds,** each synthesised in code, with preview and volume.
- **Recent timers.** The last 10 timers are kept on your device, newest first. Restart one with a click or
  <kbd>Alt</kbd>+<kbd>1</kbd> to <kbd>Alt</kbd>+<kbd>0</kbd>.
- **Backgrounds.** Choose from 7 public-domain or CC0 photos, or Plain.
- **Light, Dark or System theme.**
- **Offline and installable.** Once loaded, it works with no network and can be installed as an app.
- **Private by design.** There is no backend, no account and no analytics. Settings and recent timers stay in your
  browser's local storage.
- **Up to four timers at once.** Each has its own tile; a fifth start is refused with a note.
- **Keyboard first,** and usable on phones down to 360 px wide.

## Keyboard

| Key                                                       | Action                                                                    |
| --------------------------------------------------------- | ------------------------------------------------------------------------- |
| Any letter or digit, or <kbd>/</kbd>                      | Focus the command bar                                                     |
| <kbd>Enter</kbd> (in the bar)                             | Start the timer                                                           |
| <kbd>Space</kbd>                                          | Pause or resume (with several timers, the one you're in)                  |
| <kbd>Esc</kbd>                                            | Stop the timer (with several, the one you're in), or clear the bar        |
| <kbd>Alt</kbd>+<kbd>1</kbd> … <kbd>Alt</kbd>+<kbd>0</kbd> | Start recent timer 1 to 10 beside the others (<kbd>Option</kbd> on a Mac) |

On Linux, Chrome and Firefox reserve <kbd>Alt</kbd>+<kbd>1</kbd> to <kbd>Alt</kbd>+<kbd>9</kbd> for switching tabs.

## Development

You need Node 26 (see `.nvmrc`).

```bash
npm ci
npm run dev          # local dev server
npm run lint
npm run typecheck
npm run test:ci      # Vitest with the 100% coverage gate
npm run e2e          # Playwright, desktop and phone (builds and serves on port 4173)
npm run build        # production build in dist/
```

The stack is React 19, TypeScript 6 and Vite 8 with vite-plugin-pwa, tested with Vitest and Playwright (with axe). Coverage
must stay at 100% for statements, branches, functions and lines.

## Project layout

| Path                               | What's there                                                                                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `src/`                             | The app: `domain/` (pure logic), `timer/`, `audio/`, `recents/`, `settings/`, `storage/`, `pwa/`, `components/` |
| `e2e/`                             | Playwright end-to-end, accessibility and offline tests                                                          |
| `contracts/`                       | Module and asset contracts the code is built against                                                            |
| `docs/architecture/chronograph.md` | Design: component tree, modules, data flow, theme tokens, threat model, plan                                    |
| `docs/adr/`                        | Architecture decision records                                                                                   |
| `docs/security/`                   | CSP, hosting checks and accepted risks                                                                          |
| `ASSETS.md`                        | Licence and source for every bundled sound, photo, font and icon                                                |

## Deployment

Every merge to `main` deploys to GitHub Pages through `.github/workflows/pages.yml`. The workflow runs CI and the
security gates, checks the built output, deploys, and then checks the live site. `main` accepts changes only through
pull requests with all four required checks green.

## Security

The baseline is OWASP ASVS 4.0.3 Level 1. The app has a strict Content Security Policy and makes no runtime network
calls beyond its own files. CI runs lint, tests, a build-output gate, `npm audit`, gitleaks (full history), osv-scanner,
semgrep, trivy (dependencies, secrets and misconfiguration) and zizmor. See `docs/security/`.

## Credits

The sounds and icons are original to this project (CC0-1.0). The background photos are CC0 or US Government public
domain, from Wikimedia Commons and NASA. Authors and sources are listed in [ASSETS.md](ASSETS.md).

More documentation is on the [wiki](https://github.com/dirkharrington/chronograph/wiki).
