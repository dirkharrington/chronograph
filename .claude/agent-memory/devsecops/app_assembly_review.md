---
name: app-assembly-review
description: F19 App assembly reviewed 319eab5 then 37914d3 (both PASS WITH NOTES, 2026-12-11); unlock-retry Medium and toast Low fixed; residual Info items for F20
metadata:
  type: project
---

F19 first review (head 319eab5, 2026-12-11): PASS WITH NOTES. All 5 scanners ran with 0 findings.
Verified then:
- ErrorBoundary shows no error text (ASVS 7.4.1).
- Reset calls forceRemove on only the three chronograph keys.
- The boundary wraps AppServicesProvider, which has no dispose, so a crash does not drop a ring.
- The matchMedia colour-scheme query in main.tsx is design-prescribed (3.8) and allow-listed by 7.1 rule 6.
- No CSP sinks.

Fixed at 37914d3 (contract 1.8.0, fa66837), re-reviewed 2026-12-11, PASS WITH NOTES:
- Medium, closed: audio unlock never retried. Before the fix, the first touch pointerdown (not activation-triggering under the HTML spec) removed the listeners. Now capture listeners for pointerup, click and keydown stay until the status leaves locked (via subscribe) or the component unmounts. There is no pointerdown listener, and nothing is attached if audio is already ready. Tests cover: pointerdown alone does nothing, pointerup alone unlocks, a rejected unlock is retried, StrictMode leaves one listener set, unmount removes all three, and capture beats stopPropagation.
- Low, closed: the update toast now shows only while idle. It is derived from props on each render (no latch), so needRefresh can't be lost. A test shows it reappears after stop with no new edge.

Residual Info (no owner action required now):
- In useAudioUnlock, `detach` references `const unsubscribe` before it is declared. If a subscribe implementation ever called its listener synchronously, this would throw a TDZ error. The current audioService only adds the listener.
- The audioService never returns to `locked`. If iOS interrupts or suspends the context after `ready`, nothing re-resumes it. This predates F19.
- The colour-scheme query string is duplicated between main.tsx and useTheme.ts (outside the F19 row).
- F20 must keep usePwaStatus's needRefresh sticky until update or dismiss, and reload only the calling tab.

**Why:** alarm audibility is the availability asset in design 8, goal 2. There is no ASVS L1 ID for it.
**How to apply:** at F20 review, check the needRefresh stickiness, prompt mode, and that a reload happens only in the calling tab. If any audio change re-adds pointerdown or removes the listeners on a gesture, treat it as the regression. Related: [[times-up-alert-review]] [[timer-controller-review]]
