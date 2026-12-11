---
name: open-security-notes
description: Chronograph open security notes and accepted risks from reviews (F0 onward) - eslint overrides, lint gaps, dev licences
metadata:
  type: project
---

F0 review (head a5c1399, 2026-12-10): PASS WITH NOTES.
- `overrides` force eslint-plugin-react 7.37.5 and jsx-a11y 6.10.2 onto ESLint 10 (their peer ranges stop at 9). Probed: all T1 rules still fire. Not formally accepted by the user yet. Drop the overrides once the upstream plugins declare ESLint 10 support.
- Fixed since (W1c, D1): `no-console` (T7) added; security rules cover js/jsx/ts/tsx; `.gitignore` has `.env*`.
- Dev-only licences outside the D4 allowlist (MPL-2.0 axe-core and lightningcss, BlueOak, CC-BY-4.0 caniuse-lite) are report-only under D4. Prod deps (react, react-dom, scheduler) are MIT.

**Why:** these carry into D1/D2/D4 CI work and later frontend reviews.
**How to apply:** at the next review check whether the open items were fixed. If they recur, build them into D1 as a lint-canary check ([[scanner-quirks]]).
