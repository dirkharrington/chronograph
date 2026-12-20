---
name: comments-only-review
description: Comments-only batch (docs/comments-*) review method and results; 6102dab state stores PASS
metadata:
  type: project
---

Unit 2 (docs/comments-state 6102dab, storage/settings/presets/recents) reviewed 2026-12-20 against 880d2dc: PASS, no findings. 14 lines, scan 5 ran, 0 failed.

Unit 1 (docs/comments-timer d4f6788, domain/timer) reviewed 2026-12-20 against 880d2dc: PASS WITH NOTES. "The timeout clamp is only defence in depth" matches design 3.3, and holds because keys.ts and the parser cap segmentMs at 24 h and both restoreTimer and tick rebase. Low: the restoreTimer comment mentions sleep, but a live tab that slept rings on wake through tick, with no 60 min window (Q13). Closed at b1990ae: PASS.

Unit 7 (docs/comments-components-panels 497fa1f, Recents and SettingsDialog) reviewed 2026-12-20 against 880d2dc: PASS, no findings. "Typing aid only, parseDuration enforces" holds: both judge() paths call it before add/edit, and design 3.1 says the same.

**Why:** the only risk in a comments-only diff is a false statement about a control (version gate, size and label limits, memory mode), which could lead someone to remove it.
**How to apply:** confirm mechanically that only whole-line comments changed (token stream equal once comments are stripped, no tool directives), then check each claim against the code, including callers: useSyncExternalStore use, storageArea filter in createBrowserServices, pinTimer dropping lastUsedAtMs, Date limit 8.64e15.

Unit 8 (docs/comments-tests abea7bb, tests/ and process-backgrounds.js) reviewed 2026-12-20 against 880d2dc: BLOCK. The f0cClean comment in security-sinks.test.ts says other objects with a document property must stay legal, but the rule bans write/writeln through ANY `x.document` (res.document.write is flagged). No flagged test case covers an object other than window/globalThis/self, so narrowing the selector would pass every test. Lows: WCAG's current cut-off is 0.04045 (0.03928 before May 2021); size-free media queries are allowed besides MEDIA; LENGTH_RULE skips negative lengths (`-4px`); breakpoints.ts also holds length literals; writeln has no template-literal case. Existing gap: ``window[`document`].write(x)`` is not flagged. All six comments fixed at f83e361: PASS.

Unit 9 (docs/comments-e2e 097487b, e2e specs) reviewed 2026-12-20 against 004b2ff: PASS WITH NOTES. Lows: the timer.spec "Over five minutes late" is wrong (openApp boots at T0 = NOW - 60 s, so `activeRunning(..., -300_000)` is about 4 min late when restoreTimer runs); the focus-view "Polled" comment names the store, but the poll reads document.fullscreenElement; the photo-contrast heading is not large because of 20 px AND weight 600, not the size alone (20 px bold would be large). e2e trap: any lateness in a seed is 1 min less at boot than its offset from NOW.
All three Lows fixed at 9c64881 (plus a clearer pins.spec comment): PASS.
