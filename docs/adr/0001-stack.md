# ADR 0001: Stack

- Status: **Accepted** (user approved the proposed defaults, 2026-12-10)
- Date: 2026-12-10
- Deciders: user (confirm), architect (proposal)

## Context

Chronograph is a greenfield, frontend-only PWA (see `PLAN.md`, `CLAUDE.md`). It has no backend, no accounts and makes no
runtime network calls. `PLAN.md` already names the technology family (React 19, TypeScript strict, Vite,
vite-plugin-pwa, Vitest + RTL + coverage-v8 at 100%, Playwright, ESLint + Prettier). This ADR pins the versions that are
current on 2026-12-10, covers the gaps (Node version, test environment, validation and font packages) and records one
real conflict: TypeScript 7 against the lint toolchain.

## Options considered

| Area | Options | Notes |
|---|---|---|
| UI framework | React 19, Preact, Solid | React is already agreed in PLAN.md |
| TypeScript | **6.0.x**, 7.0.x (native port), 7.0 for `tsc` + 6.0 for lint | typescript-eslint's peer range stops below TS 6.1, and TS 7.0 ships no compiler API. Linting with type information does not work on TS 7 yet |
| Build | Vite 8, (no realistic alternative) | Vite 8 bundles with Rolldown |
| Test env | jsdom, happy-dom | jsdom is closer to browser behaviour for focus, `<dialog>` and keyboard events |
| Runtime validation of localStorage | hand-written type guards, zod, Ajv at runtime | Ajv compiles validators with `new Function`, which a CSP without `unsafe-eval` blocks. Zod adds about 13 kB for 3 small schemas. Guards are tiny, and a test checks them against the JSON Schema contract |
| Font | self-hosted Figtree via `@fontsource-variable/figtree`, system stack | No runtime network calls are allowed, so the font is bundled |

## Decision

| Concern | Choice | Version found 2026-12-10 | Evidence |
|---|---|---|---|
| Language | TypeScript, `strict: true`, plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` | **6.0.x** (7.0 stable since 2026-07-08, 7.1 at RC; see Confirm #1) | devblogs.microsoft.com/typescript: 6.0 on 2026-03-23, 7.0 on 2026-07-08, 7.1 RC |
| UI | React + react-dom | **19.3.x** | react.dev blog "React 19.3", 2026-09-09 |
| Build / dev server | Vite | **8.4.x** (8.0 2026-03-12, 8.4 2026-11-26) | vite.dev/blog |
| PWA | vite-plugin-pwa (Workbox `generateSW`) | **2.0.x** (2.0.0, peer range includes Vite 8; checked with `npm view` 2026-12-10); Workbox 7.4 | npm registry |
| Runtime | Node.js (dev/CI only) | **26.x LTS** (Active LTS since 2026-10) | nodejs.org release schedule |
| Package manager | npm (bundled with Node 26), `package-lock.json` committed, `npm ci` in CI | bundled | |
| Unit / component tests | Vitest + `@vitest/coverage-v8`, environment jsdom | **5.1.x** (5.1.2 latest, checked with `npm view` 2026-12-10) | npm registry |
| Component testing | @testing-library/react + @testing-library/dom + @testing-library/user-event + @testing-library/jest-dom | RTL **16.3.x**; others: latest at scaffold (not verified) | npm / GitHub releases |
| Coverage gate | 100% statements, branches, functions, lines | | PLAN.md |
| E2E | Playwright (`@playwright/test`), projects `desktop` (Chromium 1280x800) and `phone` (Chromium, 360x780, touch) | **1.65.2** (2026-12-01) | Playwright release trackers |
| Accessibility checks | @axe-core/playwright in every e2e page state | **4.11.3** (2026-04-30) | npm dist-tags via ecosyste.ms |
| Contract conformance (dev only) | Ajv 2020 (`ajv/dist/2020`) inside Vitest only, never shipped | 8.x (not verified) | |
| Lint | ESLint flat config + typescript-eslint (type-aware) + eslint-plugin-react-hooks + eslint-plugin-jsx-a11y + eslint-plugin-react (`no-danger`) | ESLint **10.8.x** proposed; F0 resolved **10.16.0** (10.0 2026-02; v9 EOL 2026-08-06); typescript-eslint 8.x (8.75.0 at F0); jsx-a11y 6.10.2 and react 7.37.5 under npm `overrides` (see Consequences) | eslint.org blog; typescript-eslint issue #12518; `package.json` |
| Format | Prettier | 3.x (not verified) | |
| Font | `@fontsource-variable/figtree` (SIL OFL 1.1), self-hosted woff2 | latest at scaffold | Confirm #3 approved 2026-12-10 |
| Datastore | Browser `localStorage`, versioned JSON payloads | n/a | ADR 0003 |
| Backend | none | n/a | PLAN.md |

Rules that come with the stack:
- `engines.node: ">=26 <27"` and `.nvmrc` = `26`. CI uses the same.
- Exact versions are resolved in `package-lock.json`. Dependabot (devsecops) proposes updates.
- No CDN, no runtime third-party script, no analytics.
- Vite `build.sourcemap: false` and `build.assetsInlineLimit: 0`, so no `data:` URLs are needed in the CSP.
- Plugin compatibility with ESLint 10 (react-hooks, jsx-a11y, react) is checked at scaffold time. If one has no ESLint 10 release,
  the scaffold task records the gap in `.team/progress.md` and uses the closest working version rather than downgrading ESLint.

## Consequences

- TypeScript 6.0 is the last JavaScript-based compiler. Typecheck is slower than TS 7, which doesn't matter for an app this size.
  Moving to TS 7 later is a version bump plus a check that typescript-eslint supports it. That makes it easy to reverse.
- Vitest 5 and Vite 8 are recent majors. Plugins that pin older peers (for example old vite-plugin-pwa releases) won't install.
- Web Audio, Notifications, `matchMedia` and the service worker are absent or partial in jsdom. Every module that touches them
  takes an injected dependency (see `contracts/modules.md`), so unit tests use fakes and e2e covers the real browser.
- Bundling Figtree adds about 40-60 kB of woff2 to the precache.
- **ESLint plugins outside their peer range (recorded at F0, 2026-12-10).** `eslint-plugin-jsx-a11y` 6.10.2 and
  `eslint-plugin-react` 7.37.5 declare `eslint` peer ranges that stop at 9. They run on ESLint 10.16.0 through npm
  `overrides` in `package.json` (`"eslint": "$eslint"` for each), which replaces their peer with the root ESLint.
  Unsupported upstream, they could silently load no rules or crash on an ESLint 10 minor. The CI **lint canary** (task
  D1) guards this: a fixture that breaks `react/no-danger`, a `jsx-a11y` rule and a `react-hooks` rule must fail lint
  with each rule id reported. If the canary fails, lint is not trustworthy for T1 (XSS) or accessibility. Pin ESLint to
  the last 10.x minor that passes (not back to 9) until the plugins work, and don't skip the canary. **Remove both ESLint `overrides` entries** (and recheck the canary) once each plugin
  publishes a release whose peer range includes ESLint 10. Dependabot PRs for these plugins are the trigger to check.
- **`glob` outside `workbox-build`'s range (2026-12-20).** `workbox-build` 7.4.1, the latest, asks for `glob` ^11, whose
  versions have open advisories. An npm `overrides` entry gives it `glob` 14.0.9. It calls only `globSync` with `cwd`,
  `follow` and `ignore`, and the build output was byte-identical. The offline e2e tests (`offline.spec.ts` and
  `background-rotation.spec.ts`) fail if a later version drops the app shell or photos from the precache list;
  `check-dist.mjs` doesn't check that the list is complete. `glob` 14 bundles its own copies of `minimatch`,
  `brace-expansion`, `lru-cache` and `path-scurry`, which lockfile scanners can't see: for an advisory in one of those,
  check the bundled version too. **Remove the entry** once `workbox-build` asks for a patched `glob`.

## Confirm (user)

1. **TypeScript 6.0 instead of 7.x.** "Latest stable" is 7.0 (7.1 at RC), but typescript-eslint didn't support it when checked
   (peer range `<6.1.0`, crashes in `typescript-estree`). Proposal: 6.0.x now, move to 7.x once typescript-eslint supports it.
   Alternative: TS 7 `tsc` for typecheck plus TS 6 for lint (two compilers to keep in step).
2. **Node 26 LTS** for development and CI.
3. **Figtree is SIL OFL 1.1, not CC0.** The CC0 rule in `CLAUDE.md` covers sounds and images. Proposal: allow OFL-1.1 for
   fonts only and list the font in `ASSETS.md`. Alternative: a system font stack (no licence question, loses the approved look).
   **Approved by the user on 2026-12-10** (design Q3): OFL-1.1 for fonts only.
4. Versions marked "not verified" are taken as latest stable at scaffold time and recorded in `.team/progress.md`.
