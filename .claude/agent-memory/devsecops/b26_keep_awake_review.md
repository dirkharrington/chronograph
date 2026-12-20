---
name: b26-keep-awake-review
description: B26 wake lock review (f027e46 vs f7fe40f) PASS; lock-lifetime race analysis, drawio/PNG diagram check method
metadata:
  type: project
---

B26 keep-awake (f027e46, base f7fe40f = main) reviewed 2026-12-15: PASS, no findings.

- Lock lifetime in src/platform/wakeLock.ts relies on a `wanted` flag plus one shared `pending`: release-before-grant releases the late sentinel; release then re-acquire while pending keeps it. Only one request in flight, so two live sentinels cannot coexist. acquire/release never reject (safeRelease wraps sync throw and rejection).
- Gesture order holds because FocusViewStore.enter() calls set() (listeners) before fullscreen.request(); keepAwake acquires synchronously in the listener. If enter() is ever reordered, B26 breaks silently: re-check that line on focus view changes.
- Diagram check method: `git show` the .drawio/.png into the scratchpad; parse XML with ElementTree (tags/attrs set, grep image=/link=/UserObject/&lt;tag); walk PNG chunks (these exports have only IHDR/IDAT/IEND, no embedded XML or paths).
- `git grep -P` bidi check reports "Binary file ... matches" for architecture.png and milky-way.webp: pre-existing binary noise, not findings.

Related: [[f21-e2e-review]], [[scanner-quirks]]
