---
name: label-bidi-gap
description: Design 3.1 normaliseLabel strips only \p{Cc}; bidi/format chars (\p{Cf}, e.g. U+202E) pass into labels. Flagged Low on F1, 2026-12-10
metadata:
  type: project
---

F1 review (commit c5b7e23, 2026-12-10): `normaliseLabel` matches the design (drop `\p{Cc}` only), so U+202E/U+2066-2069/U+200B/U+FEFF survive into labels shown in cards, document.title and notifications. Raised as Low (ASVS 5.1.3/5.2.2 hardening), owner architect (spec) + frontend. Not yet accepted or fixed.

**How to apply:** if it reappears in F4 (recents) or render reviews, propose a check (test in duration.test.ts asserting `\p{Cf}` bidi controls are removed, or a semgrep rule) instead of repeating the note. If the user accepts the risk, record who accepted it here.
