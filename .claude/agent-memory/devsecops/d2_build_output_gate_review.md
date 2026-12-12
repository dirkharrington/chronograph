---
name: d2-build-output-gate-review
description: D2 check-dist.mjs independent review at 8fcd941 (2026-12-11, PASS WITH NOTES); verified bypasses (ISO-2022-JP SVG, HTML comment/quote parser gaps), probe method, follow-ups
metadata:
  type: project
---

D2 (.github/scripts/check-dist.mjs, 28 fixtures, docs/security/csp.md, two ci.yml steps) reviewed independently at 8fcd941 on 2026-12-11: **PASS WITH NOTES**. The builder (another devsecops agent) had already self-reported PASS WITH NOTES. That self-verdict didn't count.

Verified sound: the csp.md fenced policy is byte-equal to design s.8. Each fixture fails on its own rule for the intended reason. The good fixture holds 77 duplicate 64 KiB padding entries (5,046,272 B), so it only passes if dedupe works. The BOM case is written under mkdtemp(os.tmpdir()) and removed in a finally block. ci.yml has no `${{ }}` in run, no new actions, and contents: read. A real build (`npx vite build --outDir <scratch>/dist`) passes with 24 unique precache URLs and 2.30 MB. Parse errors fail closed. Scan: gitleaks, semgrep, trivy and zizmor 0; osv shows the 4 accepted dev Mediums. The fixtures trip no scanner, and svg--utf16 is clean ASCII in UTF-16LE.

Bypasses verified in Chromium through the repo's playwright plus a node http server:
- **Medium (ASVS 5.2.7):** an SVG with `<?xml version="1.0" encoding="ISO-2022-JP"?>` and `<scr ESC(B ipt>` executes when served as `image/svg+xml` without a charset, which is exactly what GitHub Pages sends (curl on pages.github.com). It doesn't execute with `; charset=utf-8`. Fix: reject C0 bytes other than tab/LF/CR, any non-UTF-8 encoding declaration, any `<?` other than the XML declaration (this also covers xml-stylesheet/XSLT), and any DOCTYPE.
- Low (14.4.3): `<!-->`, `<!--->` and `--!>` end a comment in HTML but the gate's regex doesn't stop there, so a script placed before the CSP meta is hidden. A stray `"` or `'` in an attribute name (`<meta x">`) also hides the following tags. Fix: handle the HTML comment end states, or fail on any `"` or `'` outside attribute values.
- Low: other .html/.xhtml/.xml files in dist get no check (public/*.html, visualizer stats.html). Inline `sourceMappingURL=data:` passes (14.3.2). srcset, imagesrcset, xlink:href, object data, meta refresh and absolute same-origin sibling URLs aren't checked by links.
- Info: V8 JSON.parse messages echo raw source newlines, so `fail('precache', e.message)` can print a line starting with `::` (workflow command). Fix: show(e.message). Self-test leaves untested: the symlink branch, svgz, the undecoded-& links branch and a forbidden token in the policy doc.

**Re-review at 1bb232f (main 587a251 merged), 2026-12-11: PASS WITH NOTES.** The rewrite closes every earlier finding: 42 of my 45 probes now fail, and the builder's 55-case self-test passes. The script uses an HTML tokenizer, an extension allowlist, any-sourceMappingURL and wider links. Real builds at `/chronograph/` and `/` pass with no false failures. dist index.html holds only html, head, meta, link, script, title, body and div. Results verified in Chromium:
- The 3 remaining probes don't execute same-origin, so they're Low or Info. An XHTML iframe with `src=data:` runs in an opaque origin with storage disabled. `<use href=data:>` is blocked ("Unsafe attempt"). `<a href=data:text/html>` is blocked because top-level navigation to data: is refused.
- **New Medium (5.2.7):** double encoding inside an XHTML `srcdoc` gets through. Example: `<h:iframe srcdoc="&lt;iframe src=&quot;jav&amp;#x61;script:...&quot;&gt;">`. decodeReferences is a single pass, so `javascript:` never shows. The nested javascript: iframe runs same-origin (localStorage write ok, parent SVG doc readable), and the gate passes it. Fix: reject the XHTML namespace URI in raw, decoded and compact views (`xht&#x6d;l` with an entity also passes today), decode to a fixed point, and reject srcdoc, iframe, embed and object.
- Low (T16, design 6.1): three tokenizer differentials hide a sibling-path script placed after the CSP. They are `<noscript><a title="</noscript><script src=/other/x.js>">` (noscript is raw text when scripting is on), `<svg><title><script src>` (an HTML integration point) and `<svg><textarea><script href>` (an SVG script). Chromium ran all three; the gate passed them. Fix: an element allowlist for index.html.

**Why:** D2 also runs in D7 pages.yml before deploy. It's the only control for directly opened SVGs and for build drift.
**How to apply:** at the D2 follow-up re-review, rerun the probe set (variants of fixtures/good passed to the CLI from a scratch copy) and the Chromium ISO-2022-JP test. Related: [[f20-pwa-csp-review]] [[scanner-quirks]]
