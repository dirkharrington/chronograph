---
name: b24-b25-sound-review
description: feat/b24-b25-sound 33fc7d3 PASS WITH NOTES + B25c f95e52c PASS; session claim order on first-tap Start, detectDevice scope, Escape-on-phone probe harness
metadata:
  type: project
---

feat/b24-b25-sound at 33fc7d3 (vs 674fd9f), reviewed 2026-12-14: PASS WITH NOTES, no Critical/High/Medium/Low.
Scanners clean (gitleaks 6 commits, semgrep 0, osv 0 after 4 accepted GHSAs, trivy 0, zizmor 0); contracts/docs diff empty; no package/CSP/index.html/workflow change; no bidi.

**Info (no ASVS L1 requirement, availability of the alarm):** `unlock()` no longer claims the session, and `useAudioUnlock` listens in capture on pointerup/click/keydown. So when Start is the first gesture on a locked page, the context is created and resumed under `'auto'` BEFORE the click's `setArmed(true)` claims and resumes again. PR #36 claimed before `createContext`. The setArmed and preview paths themselves keep claim, silence, resume with no await. Ask that the B25c iPhone checklist include: fresh load, ringer silent, first tap = Start, let it ring. Owner: architect (checklist), ux-frontend (fix if it fails, e.g. claim in unlock while locked).

**Escape on phone:** builder claimed Escape doesn't close Settings on the phone project. Not reproduced: Escape after slider Home, focus only, a radio check, and the builder's full sequence all close it on phone + desktop (3 repeats). Existing specs (progress-direction, background-rotation, keyboard) also press Escape on phone.

**Probe harness (no checkout):** `git archive <sha> | tar -x -C <scratch>`, symlink node_modules, copy playwright.config.ts with port 4173 -> 4199 (main config has reuseExistingServer, so 4173 could reuse another branch's server), add a zz-probe spec importing from ./fixtures, run `--project=phone --project=desktop`. Chromium 1255 was already installed.

**How to apply:** if AUDIO_SESSION_POLICY flips to 'on-sound' (B25c), re-check that no path holds 'playback' forever (preview with createContext throwing leaves previewWanted true until stop()). See [[ios-audio-review]].

**B25c flip (f95e52c vs b224efa, 2026-12-14): PASS.** One-line diff (`AUDIO_SESSION_POLICY` -> 'on-sound' + doc comment); scanners clean. On-sound only shortens claim time compared with while-armed. Residual (Info): `createContext` (`new Ctor()`) or `playSilence` throwing inside `unlock()` rejects `preview()` before `previewWanted` resets, so 'playback' is held until `stop()`. Availability/UX only, not ASVS.
