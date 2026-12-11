---
name: timer-controller-review
description: F9/F9b/F9c timerController reviews. F9 fixed 38e2d51; endsAtMs bound F9b eff54d9; dispose silencing F12 461411d; F9c lateRing (7bad5f9) view-only; F18b render note closed 668ef50
metadata:
  type: project
---

**F9 history.** The first review (head 359231d) found two Mediums and a Low. Builder D fixed all three at 38e2d51, re-reviewed 2026-12-10 as PASS WITH NOTES:
- The deadline is now armed only on a state change, at boot or on adoption. A test checks that the display tick never touches it.
- The delay is clamped to [0, 2^31-1], and an early fire re-arms the deadline for the remainder.
- persist runs before the ring callbacks, and the callbacks are in try/catch.

**F9b (eff54d9, reviewed 2026-12-10, PASS WITH NOTES).** This closes the endsAtMs bound. clampRunning in timerMachine rebases a running timer to now + segmentMs when endsAtMs - now > segmentMs + 1000. It runs in restoreTimer (at boot and on adoption) and on tick. The clamp is idempotent and adoption never writes back, so tabs cannot ping-pong writes. The guard caps segmentMs at 24 h, which is below 2^31-1, so a timer can't fire early in a loop. Paused timers are bounded by remainingMs <= segmentMs in the guard.
- Info, accepted by the contract: when the clock is set back, the rebase restarts the full segment instead of keeping the real remainder, so the ring can come up to segmentMs late per clock jump.

**Closed in F12.**
- dispose() while ringing: closed in F12 (461411d, 2026-12-10): createBrowserServices wraps controller.dispose to call alarm.silence() after it; tested. Keep the wrapper if the composition root is refactored.

**F9c (7bad5f9, reviewed 2026-12-11, PASS WITH NOTES).** lateRing is view-only: it is set in commit/boot from state, and arming, persist and notifyRing read only state. The keys.ts serializer builds each field explicitly and a test asserts that 'lateRing' never reaches the backend. The guard bounds stored endedAtMs to an integer in [0, 8.64e15], so NaN is impossible. A future end gives null. endedAtMs=0 gives a late ring "ended 1970", which is cosmetic. Each tab derives lateRing itself and adoption never writes, so there is no ping-pong.
- Info for F18b, closed at 668ef50 (2026-12-11): TimesUpAlert renders lateRing.endedAtMs through formatClockTime (Date getHours/getMinutes) as JSX text, with no HTML sink. lateRing is set only when endedAtMs < now, so the Date is always valid.
- Pre-existing, not F9c: restoreTimer passes a stored ringing state through at any age (no RESTORE_RING_WINDOW check), so a tampered old ring rings at boot until dismissed.

**Why:** alarm reliability is a threat-model asset (design section 8), and ADR 0002 is its mitigation.
**How to apply:** If F9b is not merged, the endsAtMs bound is still open on main. Related: [[scanner-quirks]]
