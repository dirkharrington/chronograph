# Hosting record: GitHub Pages

What GitHub Pages actually sends for `https://dirkharrington.github.io/chronograph/`, and the status of each control in
design section 8.1 (ADR 0005; T8, T9, T13, T16; ASVS 4.0.3 L1). Owner: devsecops (D7b). Update this file when the host,
the domain (Q15) or the base changes, or when the `verify` job in `.github/workflows/pages.yml` starts failing.

## How it is checked

- **On every deploy.** The `verify` job in `pages.yml` runs after `deploy` on `main`, with `permissions: {}`, no
  checkout and no token, and runs `.github/scripts/check-pages.sh` on the deploy job's `page_url`. It asserts (a)-(h)
  below and fails the run if any one fails. The job fetches the script from `raw.githubusercontent.com` at the run's
  own commit (`GITHUB_SHA`); the reasons for that over a checkout are in the job's comment.
- **Live bytes (h).** The `build` job hashes `dist/index.html`, `dist/sw.js` and `dist/manifest.webmanifest` right
  after the D2 gate and before the upload, prints the three sha256 values in its log, and outputs them. `verify`
  passes them to the script through env (`EXPECT_INDEX_SHA256`, `EXPECT_SW_SHA256`, `EXPECT_MANIFEST_SHA256`), and
  (h) fails unless the live bytes have exactly those hashes. So the HTML that (b) and (c) read as text is the HTML
  D2 parsed before upload: a host-side change to `index.html` (a weaker meta in a comment, in raw text, or after
  the real one) can't pass on the text checks alone. The script exits 1 before any request if a hash is missing or
  isn't 64 lower-case hex digits.
- **By hand.** Take the three hashes from the `build` job's log of the deploy run (step "Hash index.html, sw.js and
  manifest.webmanifest"), or hash the files in that run's `github-pages` artifact
  (`gh run download <run-id> -n github-pages`, then untar `artifact.tar`). The artifact is kept for 1 day only
  (`upload-pages-artifact` defaults to `retention-days: 1`; the run of `db6d860` shows `expires_at` 24 hours after
  `created_at`), so after that the build job's log, kept for the repository's log retention, is the source. Then run
  `EXPECT_INDEX_SHA256=… EXPECT_SW_SHA256=… EXPECT_MANIFEST_SHA256=… sh .github/scripts/check-pages.sh https://dirkharrington.github.io/chronograph/`
  (needs `curl`, `jq`, and `sha256sum` or `shasum`; exits 1 if one is missing). A local `npm run build` of the same
  commit is no substitute: the bundler's chunk names depend on the absolute path of the checkout (two clones of
  `db6d860` at different paths gave different names for byte-identical chunks, 2026-12-13), so `index.html` and
  `sw.js` differ from the CI build while `manifest.webmanifest` matches. `gh api
  repos/dirkharrington/chronograph/pages --jq .https_enforced` for the setting the script can't read (the API needs
  a token).
- **Tests.** `.github/scripts/check-pages.test.sh` (run in `ci.yml` under `sh`, which is dash on the runner) checks
  the script's exit codes offline: a curl stub serves a fixture site and refuses any option the script doesn't use
  (`-L` included). It covers good and bad argument and hash forms, a CSP meta inside a comment, an abrupt `<!-->`
  comment, a duplicate CSP, `unsafe-` and character references in the CSP, a weaker referrer after the real one,
  a hash mismatch for each of the three files, 301 and 302 answers that must not be followed, the woff2 rule, and
  missing tools.

## Live results, 2026-12-13

Deployment of `db6d860` (main; `pages` run 49033391743, created 2026-12-12T22:17:24Z). Script run at
2026-12-13T12:34:29Z from a workstation, with the hashes of `index.html`, `sw.js` and `manifest.webmanifest` from that
run's `github-pages` artifact (`ec0cc823…`, `661cd54d…`, `0c17978c…`):

```text
ok: (a) index answers 200 text/html; charset=utf-8
ok: (b) exactly one CSP meta, non-empty, no unsafe-
ok: (c) exactly one referrer meta, content no-referrer
ok: (d) manifest answers 200 application/manifest+json; id, start_url and scope equal the base
ok: (e) sw.js answers 200 with a JavaScript content type
ok: (f) http:// answers 301 with location equal to page_url
ok: (g) js: a shipped .js answers 200 text/javascript or application/javascript
ok: (g) css: a shipped .css answers 200 text/css
ok: (g) woff2: none shipped (not in index.html, the manifest, the precache list or the .css)
ok: (g) webp: a shipped .webp answers 200 image/webp
ok: (g) svg: a shipped .svg answers 200 image/svg+xml
ok: (g) png: a shipped .png answers 200 image/png
ok: (h) index.html: live bytes match the build (sha256)
ok: (h) sw.js: live bytes match the build (sha256)
ok: (h) manifest.webmanifest: live bytes match the build (sha256)
info: strict-transport-security: absent
info: x-content-type-options: absent
info: access-control-allow-origin: *
info: cache-control: max-age=600
check-pages: all assertions passed
```

Exit 0. The same run with the hashes of a fresh local `npm run build` of `db6d860` exited 1 with `FAIL` on (h) for
`index.html` and `sw.js` only, as expected from the path-dependent chunk names above: the local and live
`index-*.js` are byte-identical under different names. Earlier negative controls (2026-12-12), each exit 1:
`https://dirkharrington.github.io/chronograph-missing/` (FAIL on (a), and on every other assertion),
`http://dirkharrington.github.io/chronograph/` and `https://dirkharrington.github.io/chronograph` (argument rejected
before any request).

No font ships yet (the Figtree package isn't installed), so (g) has no `.woff2` to fetch. The precache glob in
`vite.config.ts` includes `woff2`, so a shipped font would appear in `sw.js` and be checked; until then the script
reports "none shipped", but only while the fetched `.css` doesn't mention `.woff2`: a stylesheet that references a
font with no `.woff2` in `index.html`, the manifest or the precache list fails (g). The other five types must be
found or the check fails.

**Residuals.** (b) and (c) read tags as text and fail on any `<!--`; they don't parse raw-text elements (`<script>`,
`<template>`, `<noscript>`), so on their own they could miscount a meta there. (h) closes that: the live bytes must be
the ones D2 parsed with HTML tokenizer rules before upload. `verify` runs after the deploy, so it detects a bad live
site, it doesn't prevent one.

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
| Content-Security-Policy | 14.4.3 | No CSP header. `index.html` holds exactly one CSP meta with no `unsafe-` (b), and its live bytes are the uploaded ones (h) | **Met** by the meta element, within its limits (no `frame-ancestors`, reporting or `sandbox`). The exact string is checked by D2 on the uploaded bytes (`docs/security/csp.md`), and (h) ties the live `index.html` to those bytes |
| Framing: `frame-ancestors`, `X-Frame-Options` | 14.4.7 | Neither header sent | **Compensating control**: frame guard (design 3.12, F20b; E2E in F21). Residual (a scriptless frame shows an empty page; a framed copy with scripts shows only the notice) **accepted** in 8.1 |
| Strict-Transport-Security | 14.4.5 | No HSTS header; `github.io` not preloaded. HTTP gets 301 to the https URL (f); `https_enforced: true` | **Accepted risk** (8.1): only a first visit typed without `https://` on a hostile network can be stripped; no credentials or server-side data; the installed app starts from the https `start_url` and runs from the SW cache |
| X-Content-Type-Options: nosniff | 14.4.4 | No `nosniff` header | **Accepted risk** (8.1): every file is our own build output, typed by Pages from its extension (each type checked in (a), (d), (e), (g)); no user uploads; scripts limited to `'self'` |
| Referrer-Policy | 14.4.6 | No header. Exactly one `<meta name="referrer" content="no-referrer">` (c); live bytes equal the uploaded ones (h) | **Met** |
| Content-Type with charset | 14.4.1 | `text/html; charset=utf-8` (a); manifest, JS and CSS also carry `charset=utf-8`; types correct for `.html`, `.webmanifest`, `.js`, `.css`, `.webp`, `.svg`, `.png` (a, d, e, g); no `.woff2` ships yet | **Met** (verified by `check-pages.sh` on every deploy) |
| CORS `Access-Control-Allow-Origin` | 14.5.3 | `*` on every file checked | **Accepted** (8.1): public static files, no credentials, no server-side data |
| Permissions-Policy | (not in ASVS 4.0.3) | No header | **Accepted**, no requirement: the only permission used is notifications, from an explicit toggle; the frame guard keeps the app out of frames |
| TLS | 9.1.1 | GitHub-managed `*.github.io` certificate (Let's Encrypt), TLS 1.3; `https_enforced: true`; HTTP 301 to HTTPS (f) | **Met** |
| Origin isolation | - (T16) | Origin `https://dirkharrington.github.io`, shared by every Pages site of the account. Manifest `id`, `start_url` and `scope` are `/chronograph/` (d), so the SW is scoped to `/chronograph/` and can't control sibling sites | **Accepted** for the project site (8.1; `docs/security/accepted-risks.md`, T16). Removed by a custom domain (Q15). T13 (takeover): GitHub owns the `github.io` DNS, no `cname` is set, nothing of ours to take over; revisit with Q15 |
