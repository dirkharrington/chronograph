---
name: b30-bell-left-review
description: B30 f9b04a5 (bell before radio in Settings sound rows) PASS WITH NOTES 2026-12-15; layout-only, clipping reasoning, spec gap
metadata:
  type: project
---

B30 (ux-frontend, f9b04a5 vs parent, 2026-12-15): PASS WITH NOTES. All 5 scanners ran, 0 findings; no bidi, no local paths, no screenshots.
- Bell markup moved unchanged (title + srOnly "Preview {title}", 44 px via --target-min). Radios keep name="sound"; a button between same-name radios does not split the native group.
- 360 px: `.soundRow .choice { min-width: 0 }` with no overflow:hidden, so nothing is clipped; the longest sound title word ("arpeggio") fits. Titles come from the bundled manifest, rendered as React text.
- Info: e2e/bell-left.spec.ts checks bell left of the label and 44 px but not that the label's right edge stays inside the row/dialog. If a long sound title is added, add that check.
- Verdict file is written by the hook from the final message (.team/verdicts/<branch>.json); the reviewer does not write it.
