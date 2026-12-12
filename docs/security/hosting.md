# Hosting record: GitHub Pages

What GitHub Pages actually sends for `https://dirkharrington.github.io/chronograph/`, and the status of each control in
design section 8.1 (ADR 0005; T8, T9, T13, T16; ASVS 4.0.3 L1). Owner: devsecops (D7b). Update this file when the host,
the domain (Q15) or the base changes, or when the `verify` job in `.github/workflows/pages.yml` starts failing.

## How it is checked

- **On every deploy.** The `verify` job in `pages.yml` runs after `deploy` on `main`, with `permissions: {}`, no
  checkout and no token, and runs `.github/scripts/check-pages.sh` on the deploy job's `page_url`. It asserts (a)-(g)
  below and fails the run if any one fails. The job fetches the script from `raw.githubusercontent.com` at the run's
  own commit (`GITHUB_SHA`); the reasons for that over a checkout are in the job's comment.
- **By hand.** `sh .github/scripts/check-pages.sh https://dirkharrington.github.io/chronograph/` (needs `curl` and
  `jq`; exits 1 if either is missing). `gh api repos/dirkharrington/chronograph/pages --jq .https_enforced` for the
  setting the script can't read (the API needs a token).

## Live results, 2026-12-12

Deployment of `a1a4848` (main), created 2026-12-12T14:30:14Z. Script run at 2026-12-12T19:47:18Z from a workstation:

```text
ok: (a) index answers 200 text/html; charset=utf-8
ok: (b) exactly one CSP meta, non-empty, no unsafe-
ok: (c) exactly one referrer meta, content no-referrer
ok: (d) manifest answers 200 application/manifest+json; id, start_url and scope equal the base
ok: (e) sw.js answers 200 with a JavaScript content type
ok: (f) http:// answers 301 with location equal to page_url
ok: (g) js: a shipped .js answers 200 text/javascript or application/javascript
ok: (g) css: a shipped .css answers 200 text/css
ok: (g) woff2: none shipped (not in index.html, the manifest or the precache list)
ok: (g) webp: a shipped .webp answers 200 image/webp
ok: (g) svg: a shipped .svg answers 200 image/svg+xml
ok: (g) png: a shipped .png answers 200 image/png
info: strict-transport-security: absent
info: x-content-type-options: absent
info: access-control-allow-origin: *
info: cache-control: max-age=600
check-pages: all assertions passed
```

Exit 0. Negative controls on the same day, each exit 1: `https://dirkharrington.github.io/chronograph-missing/` (FAIL
on (a), and on every other assertion), `http://dirkharrington.github.io/chronograph/` and
`https://dirkharrington.github.io/chronograph` (argument rejected before any request).

No font ships yet (the Figtree package isn't installed), so (g) has no `.woff2` to fetch. The precache glob in
`vite.config.ts` includes `woff2`, so a shipped font would appear in `sw.js` and be checked; until then the script
reports "none shipped". The other five types must be found or the check fails.

**Headers seen** on `index.html`, `manifest.webmanifest` and `sw.js` (`curl -D -`, 2026-12-12):

| Header | Value |
|---|---|
| `content-type` | `text/html; charset=utf-8`; `application/manifest+json; charset=utf-8`; `application/javascript; charset=utf-8` |
| `strict-transport-security` | absent |
| `x-content-type-options` | absent |
| `access-control-allow-origin` | `*` |
| `cache-control` | `max-age=600` |
| `x-frame-options`, `content-security-policy`, `referrer-policy`, `permissions-policy` | absent |
| `http://…/chronograph/` | `301`, `location: https://dirkharrington.github.io/chronograph/` |
| `https://…/chronograph` (no slash) | `301`, `location: https://dirkharrington.github.io/chronograph/` |

**HSTS preload.** `github.io` is not preloaded: no `github.io` entry in Chromium's
`net/http/transport_security_state_static.json` (main, fetched 2026-12-12; `github.com` is there, `github.io` isn't),
and hstspreload.org reports status `unknown` for both `github.io` and `dirkharrington.github.io`.

**TLS.** Certificate `CN=*.github.io`, issuer Let's Encrypt `YR2`, valid until 2027-02-26; TLS 1.3 negotiated.

**Pages settings** (`gh api repos/dirkharrington/chronograph/pages` and `.../environments/github-pages`, 2026-12-12):
`https_enforced: true`, `build_type: workflow` (source "GitHub Actions"), `public: true`, no `cname`. The
`github-pages` environment has a branch policy with one rule, branch `main`.

**First deploy, 2026-12-11** (one-off curl checks after the first deploy of `60bdeeb`, before this script existed):
200s for the shipped files, the CSP meta and the referrer meta in `index.html`, manifest `scope` `/chronograph/`, HTTP
301 to HTTPS, and `gh api` `https_enforced` true.

## Section 8.1, row by row

| 8.1 control | ASVS | Observed on Pages (2026-12-12) | Status and evidence |
|---|---|---|---|
| Content-Security-Policy | 14.4.3 | No CSP header. `index.html` holds exactly one CSP meta with no `unsafe-` (b) | **Met** by the meta element, within its limits (no `frame-ancestors`, reporting or `sandbox`). The exact string is checked by D2 on the uploaded bytes (`docs/security/csp.md`) |
| Framing: `frame-ancestors`, `X-Frame-Options` | 14.4.7 | Neither header sent | **Compensating control**: frame guard (design 3.12, F20b; E2E in F21). Residual (a scriptless frame shows an empty page; a framed copy with scripts shows only the notice) **accepted** in 8.1 |
| Strict-Transport-Security | 14.4.5 | No HSTS header; `github.io` not preloaded. HTTP gets 301 to the https URL (f); `https_enforced: true` | **Accepted risk** (8.1): only a first visit typed without `https://` on a hostile network can be stripped; no credentials or server-side data; the installed app starts from the https `start_url` and runs from the SW cache |
| X-Content-Type-Options: nosniff | 14.4.4 | No `nosniff` header | **Accepted risk** (8.1): every file is our own build output, typed by Pages from its extension (each type checked in (a), (d), (e), (g)); no user uploads; scripts limited to `'self'` |
| Referrer-Policy | 14.4.6 | No header. Exactly one `<meta name="referrer" content="no-referrer">` (c) | **Met** |
| Content-Type with charset | 14.4.1 | `text/html; charset=utf-8` (a); manifest, JS and CSS also carry `charset=utf-8`; types correct for `.html`, `.webmanifest`, `.js`, `.css`, `.webp`, `.svg`, `.png` (a, d, e, g); no `.woff2` ships yet | **Met** (verified by `check-pages.sh` on every deploy) |
| CORS `Access-Control-Allow-Origin` | 14.5.3 | `*` on every file checked | **Accepted** (8.1): public static files, no credentials, no server-side data |
| Permissions-Policy | (not in ASVS 4.0.3) | No header | **Accepted**, no requirement: the only permission used is notifications, from an explicit toggle; the frame guard keeps the app out of frames |
| TLS | 9.1.1 | GitHub-managed `*.github.io` certificate (Let's Encrypt), TLS 1.3; `https_enforced: true`; HTTP 301 to HTTPS (f) | **Met** |
| Origin isolation | - (T16) | Origin `https://dirkharrington.github.io`, shared by every Pages site of the account. Manifest `id`, `start_url` and `scope` are `/chronograph/` (d), so the SW is scoped to `/chronograph/` and can't control sibling sites | **Accepted** for the project site (8.1; `docs/security/accepted-risks.md`, T16). Removed by a custom domain (Q15). T13 (takeover): GitHub owns the `github.io` DNS, no `cname` is set, nothing of ours to take over; revisit with Q15 |
