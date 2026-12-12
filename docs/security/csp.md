# Content-Security-Policy

The production build ships this policy as a `<meta http-equiv="Content-Security-Policy">` element, the first child of
`<head>` in `dist/index.html` (design section 8, ADR 0005). GitHub Pages can't send response headers, so the meta element
is the only CSP. ASVS 4.0.3 V14.4.3.

`.github/scripts/check-dist.mjs` (D2) reads the policy from the one fenced block below and fails the build unless the
built meta content equals it exactly. Keep this the only fenced block in the file. The source of the meta element is the
`CSP` array in `vite.config.ts`; a change to either needs the other, and a review by devsecops.

```text
default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; upgrade-insecure-requests
```

## Why each directive

| Directive | Reason |
|---|---|
| `default-src 'none'` | Deny by default: any fetch type not listed below (media, frames, prefetch and so on) is blocked. |
| `script-src 'self'` | Only the bundled scripts from our own origin. No inline script, no `eval` (T1). The entry script and its chunks are files under the base path. |
| `style-src 'self'` | Only the bundled stylesheet. No inline `<style>` or `style=` attributes; React writes styles through the CSSOM, which this allows. |
| `img-src 'self'` | Background photos, thumbnails and icons are bundled files. `build.assetsInlineLimit: 0` keeps them out of `data:` URLs. |
| `font-src 'self'` | Fonts only from our own origin (the planned Figtree woff2 is self-hosted, ADR 0001). No font CDN. |
| `connect-src 'self'` | No runtime network calls to other origins (T11). Same-origin covers the service worker's precache fetches and the update check. |
| `worker-src 'self'` | The Workbox service worker (`sw.js`) and its same-origin import. |
| `manifest-src 'self'` | The web app manifest, `manifest.webmanifest`. |
| `base-uri 'none'` | Stops an injected `<base>` from redirecting relative URLs. |
| `form-action 'none'` | The app has no forms that submit anywhere. |
| `object-src 'none'` | No plugins (`<object>`, `<embed>`). Listed explicitly as well as through `default-src`. |
| `upgrade-insecure-requests` | Any `http:` subresource URL is fetched as `https:` (T9, design 8.1). |

## Not in the policy, on purpose

A meta CSP ignores `frame-ancestors`, `report-uri`, `report-to` and `sandbox`, and Chrome logs an error for each, so the
policy holds none of them (design section 8). Framing is handled by the frame guard (T8, design 3.12). No source uses
`'unsafe-inline'`, `'unsafe-eval'`, `'unsafe-hashes'` or `'wasm-unsafe-eval'`. check-dist fails if the built meta or
this policy contains `unsafe-`, `frame-ancestors`, `report-uri`, `report-to` or `sandbox`.

## Limits

- `'self'` is the whole origin, `https://<user>.github.io`, not the base path. CSP can't narrow it (T16).
- A meta CSP doesn't apply to a file opened directly, such as an SVG. check-dist therefore checks SVGs against an
  **allowlist** rather than a list of known tricks (after three rounds of blocklist bypasses in the D2 reviews):
  - **Bytes:** plain UTF-8. No UTF-16 BOM, no control byte other than tab, LF and CR, no encoding declaration other
    than UTF-8 (ISO-2022-JP escape bytes can split a tag name), no `<?` other than a leading XML declaration, and no
    DOCTYPE, comment or CDATA section.
  - **References:** none. The text is decoded until nothing changes and must equal the raw text, and no `&` may
    remain, so double encoding such as `&amp;#x61;` and references inside a namespace URI both fail.
  - **Markup:** well formed, one `<svg>` root whose `xmlns` is exactly `http://www.w3.org/2000/svg`, and only the
    elements and attributes `public/icons/*.svg` use: `svg` (`xmlns`, `viewBox`, `width`, `height`), `title` (text
    only), `rect` (`width`, `height`, `rx`), `path` (`d`) and `circle` (`cx`, `cy`, `r`), the shapes also `fill`,
    `stroke`, `stroke-width` and `stroke-linecap`. No prefixed element or attribute and no other namespace, so no
    `on*`, `href`, `xlink:*`, `style`, `srcdoc` or XHTML element. Attribute values hold only letters, digits, space
    and `#.,%-`, so no `url()`, scheme or reference.
  - Extending the lists (`SVG_ELEMENTS` in check-dist.mjs) is a security change: plain geometry or presentation only,
    with a devsecops review.
- `index.html` may hold only the elements the build emits: `html`, `head`, `meta`, `title`, `link`, `script`, `body`
  and `div` (`HTML_ELEMENTS`). Elements whose content a browser parses differently (`noscript`, `template`, `svg`,
  `math`, `textarea`, `plaintext` and so on) fail, so none can hide a script or URL from the base and CSP checks.
- Only index.html and known asset types may ship.
- The meta CSP doesn't cover the service worker script, which is Workbox-generated with same-origin imports only (T10).
- Trusted Types (`require-trusted-types-for 'script'`) is an optional trial (D2) and not part of this policy. Adding it
  changes the policy, so it goes through the architect first.
