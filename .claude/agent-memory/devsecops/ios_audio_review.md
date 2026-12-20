---
name: ios-audio-review
description: fix/ios-audio 2706c54 PASS WITH NOTES; audioSession playback, in-gesture unlock, useAudioRecovery listeners; what was checked and the Info residuals
metadata:
  type: project
---

fix/ios-audio at 2706c54 (vs main b6a5fa8), reviewed 2026-12-14: PASS WITH NOTES, no Critical/High/Medium/Low.
Scanners clean (gitleaks, semgrep 0, osv, trivy, zizmor); no CSP, package.json or lockfile change; about half the diff is prettier reflow only (settingsStore paren removal is semantics-neutral).

**Why it passed:** recovery only calls unlock() while status is 'ready', so `pending` is null and no new audible sound starts; the silent buffer has gain 0; listeners removed on unmount; unlock() fires no events, so no loop. The only cast is the pre-existing `win as WindowWithAudio` (now also types `navigator.audioSession?: { type: string }`), feature-detected with `!== undefined`.

**Info residuals (owner ux-frontend, no ASVS requirement):**
- audioSession 'playback' is exclusive per MDN/W3C: on iOS it can pause the user's music on the first tap and again on each recovery after backgrounding. Product trade-off, not security. Option: set 'playback' only while ringing/previewing.
- Recovery listeners have no `{passive: true}` and run in the bubble phase; harmless (pointerup/keydown don't block scrolling, no preventDefault), but stopPropagation in a component hides that gesture from recovery (useAudioUnlock uses capture).
- While the context stays suspended, each pointerup/keydown adds a silent source+gain node that never ends until resume; bounded by user input.
- startLoop's `ctx.resume()` throwing synchronously would skip runLoop (spec says resume rejects, so theoretical). A closed context gets replaced, but a ringing loop on the old one is not moved.

**How to apply:** if session handling changes again (e.g. per-play type switching), re-check that no path starts audible audio outside a gesture or a ring, and that recovery stays gated on 'ready'. See [[timer-controller-review]], [[app-assembly-review]].
