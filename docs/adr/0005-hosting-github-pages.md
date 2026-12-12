# ADR 0005: Hosting on GitHub Pages (project site, build-time base, Actions deploy, meta-only headers)

- Status: Accepted (hosting: user, 2026-12-11). Q14 and Q15 answered by the user 2026-12-11: a public repo named
  `chronograph` with Pages source "GitHub Actions" (Q14), and the project site on `<user>.github.io`, T16 accepted (Q15).
- Date: 2026-12-11
- Amends: ADR 0004 (manifest `start_url`/`scope`, last consequence)
- Amended 2026-12-11 (contract 1.9.1): base `/` restricted to a dedicated origin (Decision, Consequences)
- Amended 2026-12-11 (D7 as built, main 60bdeeb): Deploy decision updated to the merged `pages.yml` (`$/` reusable
  workflow calls, concurrency, main-only deploy, Pages settings order); no contract change

## Context

The user answered Q2: "hosting will be on gh pages". Chronograph is a static PWA with no backend, so Pages fits. What
Pages imposes:
- **No custom response headers.** No CSP, `frame-ancestors`, `X-Frame-Options`, HSTS control, `X-Content-Type-Options`,
  `Referrer-Policy` or `Permissions-Policy` header. `Cache-Control: max-age=600` on every file.
- **HTTPS** with a GitHub-managed certificate on `*.github.io`, enforced (HTTP 301) when "Enforce HTTPS" is on.
- **Path.** A project site is served from `/<repo>/`, a user site or custom domain from `/`.
- **Origin.** All Pages sites of one account share the origin `https://<user>.github.io`.
- The repo has no remote yet.

ASVS 4.0.3 L1 V14.4 asks for several of the headers Pages can't send (design 8.1).

## Options

Deployment
1. **GitHub Actions with the official Pages actions** (`actions/upload-pages-artifact`, `actions/deploy-pages`). Short-lived
   OIDC token, `pages: write` and `id-token: write` on one job, no write access to the repo, artifact served as-is (no
   Jekyll), `github-pages` environment limited to `main`.
2. **Branch publishing** (`gh-pages` branch, pushed by an action). Needs `contents: write` in CI, keeps build output in git
   history, runs Jekyll unless `.nojekyll` is present. Rejected.
3. **A CDN in front of Pages** (to add headers). Meets every V14.4 header, but adds a vendor, cost and DNS. Not chosen:
   the user picked Pages. Kept as the upgrade path if a header becomes mandatory.

Base path
1. Hard-code `/chronograph/`. Breaks on a rename, a user site or a custom domain.
2. **One build-time value** with that default (`CHRONOGRAPH_BASE`, `config/base.ts`), read by the Vite and Playwright
   configs. Chosen.
3. Relative base (`./`). Works for assets but not for the SW scope, manifest `scope`/`id` or navigations. Rejected.

Clickjacking (14.4.7) without headers
1. Accept the risk with no control.
2. Classic frame-busting (`top.location = self.location`). Needs top-navigation rights, is defeated by `sandbox`.
3. **Frame guard**: a bundled check (`window.top !== window.self`, no inline script, CSP-safe) that doesn't mount the app
   in a frame and shows a link that opens it in a new tab. Chosen.

## Decision

- Host on **GitHub Pages as a project site**, `https://<user>.github.io/chronograph/`, until Q15 says otherwise.
- **Base**: `config/base.ts` `resolveBase(env)`: `CHRONOGRAPH_BASE` if set and not empty, else `/chronograph/`;
  validated (starts and ends with `/`, safe segments only). Vite `base`, VitePWA `scope`, manifest `id`/`start_url`/
  `scope` and the Playwright base all come from it. Manifest icons use relative `src`. Design 6.1.
- **Base `/` only on a dedicated origin** (amended 2026-12-11, contract 1.9.1, devsecops F20b review): allowed only for
  a custom domain set on Chronograph's own repository. Never for the account's user site (`<owner>.github.io`
  repository), with or without a custom domain, because that origin also serves the account's project sites: a
  root-scope SW controls their paths and its `navigateFallback` serves Chronograph's `index.html` for them, online too
  (devsecops tested it). Chosen over keeping `/` and adding a `navigateFallbackAllowlist`: the allowlist stops the
  fallback but leaves a root-scope SW controlling sibling pages, and adds a base-dependent branch to the SW config;
  the restriction needs no app change. Enforced before the build by `.github/scripts/check-base.sh` in D7 (D2 can't:
  `dist/` doesn't know its host); D7b's manifest-scope check catches a project site wrongly built at `/`.
- **Deploy** (built and merged as D7, main 60bdeeb): `.github/workflows/pages.yml` on push to `main` (and
  `workflow_dispatch`) calls `ci.yml` and `team-gates.yml` through `workflow_call` on the same commit, with the
  self-repository syntax `uses: $/.github/workflows/<file>` (GitHub's recommended form, resolving to the caller's
  commit; zizmor flags `./` as `self-repository`). `build` needs both: base guard (`check-base.sh`, which fails closed
  if `tr` or the runner's repository values are missing), build, D2 dist gate, Pages artifact. `deploy` needs `build`,
  runs only when `github.ref == 'refs/heads/main'`, and deploys with `actions/deploy-pages` in the `github-pages`
  environment, whose deployment branches are restricted to `main`. Workflow `permissions: {}`; `contents: read` on the
  gate and build jobs; `pages: write` and `id-token: write` only on `deploy`. Concurrency: workflow group
  `pages-${{ github.ref }}`, deploy job group `pages-deploy`, both `cancel-in-progress: false`. Actions pinned by SHA.
  Set the Pages source to "GitHub Actions" before the first push of `pages.yml`; otherwise the `github-pages`
  environment is auto-created with no branch rule. A `verify` job with no permissions checks the live site (D7b; not
  built yet, the first deploy was checked by one-off curl checks). Owned by devsecops (D7, D7b).
- **Headers**: the build-time meta CSP is the only CSP (string unchanged, no `frame-ancestors`/reporting/`sandbox`);
  `<meta name="referrer" content="no-referrer">`; frame guard for framing; HSTS, `nosniff`, CORS and Permissions-Policy
  are what Pages sends, recorded by D7b and accepted with the rationale in design 8.1.
- **Service worker**: unchanged strategy (ADR 0004). Pages' `max-age=600` doesn't delay updates (SW script fetched past
  the HTTP cache, revisioned precache entries). No `404.html`: one route, and the SW's `navigateFallback` covers
  in-scope navigations once installed. Design 6.2.

## Consequences

- ASVS 14.4.3 and 14.4.6 are met by meta elements; 14.4.7 by a compensating control; 14.4.4, 14.4.5 and 14.5.3 are
  accepted risks if Pages doesn't send suitable values (design 8.1). devsecops maps them in `docs/security/asvs-l1.md`.
- The shared github.io origin lets the account's other Pages sites touch this app's storage, Cache Storage and SW
  registration (T16). Accepted while all of them are the owner's code; a custom domain on this repository removes it.
  The reverse direction is closed by the base rule: Chronograph can't be deployed at `/` on the user site, so its SW
  never takes over the other sites. Serving Chronograph as the account's user site would need a different SW design
  (a new ADR).
- The URL is hard to change later: a new origin or base means users lose saved recents, settings and the installed app.
  Settle the domain (Q15) before sharing the app.
- No cost on a public repo; a private repo needs a paid plan (Q14).
- `ci.yml` and `team-gates.yml` become reusable (`workflow_call`) and stop running on their own on push to `main`;
  their concurrency groups get literal names.
- Moving to another host or a CDN later is contained: the build is host-agnostic apart from `CHRONOGRAPH_BASE`, and only
  `pages.yml` and `check-pages.sh` are Pages-specific.
