---
name: b21-settings-cog-review
description: B21 1ec3056 Settings cog icon PASS; method for inline-SVG icon reviews (no href/url, no style attr, e2e role-name selectors)
metadata:
  type: project
---

B21 (feat/b21-settings-cog, 1ec3056, reviewed 2026-12-13): PASS, no findings. Inline JSX SVG with one static path, aria-hidden, focusable=false, currentColor; name via sr-only span + title.

**Why:** pure presentational change. CSP is unaffected as long as the SVG has no href/xlink:href/url() and no inline `style` attribute (style-src would apply).

**How to apply:** for future icon swaps, grep the diff for `dangerouslySetInnerHTML|innerHTML|href|url\(|xlink|http|style=`, confirm tokens exist in src/theme/tokens.css, and confirm the e2e `getByRole('button', { name })` selectors still match the accessible name. See [[scanner-quirks]].
