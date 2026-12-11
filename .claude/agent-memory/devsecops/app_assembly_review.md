---
name: app-assembly-review
description: F19 App assembly (319eab5) PASS WITH NOTES 2026-12-11; open Medium on the audio unlock on touch (no retry), and the update toast during a running timer
metadata:
  type: project
---

F19 (head 319eab5, reviewed 2026-12-11): PASS WITH NOTES. All 5 scanners ran with 0 findings.

Verified: ErrorBoundary shows no error text (ASVS 7.4.1) and Reset forceRemoves only the three chronograph keys. The boundary wraps AppServicesProvider, and the provider has no dispose, so a crash leaves the timer and alarm running (the ring is not dropped). initTheme runs before createRoot. The matchMedia colour-scheme call in main.tsx is prescribed by design 3.8 and allow-listed by 7.1 rule 6, so it is not a policy breach. No CSP sinks.

Open (route to ux-frontend, with architect for the design text):
- Medium: App.tsx useAudioUnlock removes its listeners after the first gesture whatever the outcome. In the HTML spec, pointerdown is activation-triggering only for pointerType mouse (touch activates at pointerup or touchend), and Esc keydown never is. So on phones the first tap uses up the listeners, unlock fails, the TimesUpAlert hint "Click anywhere to turn on sound" does nothing, and the alarm stays silent. Fix: keep the listeners until audio status is ready or unsupported, and add pointerup or click.
- Low: Toasts holds the Reload toast back only while ringing. A Reload while running loads a fresh document with audio locked, so the next ring is silent until a gesture. Fix: hold it back for any status other than idle (design 2.1).
- Info: the axe 'region' exclusion comment blames jsdom layout. The real reason is top-layer dialogs. e2e/shell.spec.ts runs full axe on the idle page only.

**Why:** alarm audibility is the availability asset in design 8, goal 2. There is no ASVS L1 ID for it.
**How to apply:** when F20 (PWA) or any audio or App change lands, check whether the unlock retry and the toast hold-back were fixed. If unlock regresses again, propose a unit test: a rejected unlock, then a second gesture, must retry. Related: [[times-up-alert-review]] [[timer-controller-review]]
