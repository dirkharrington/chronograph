---
name: timer-controller-review
description: F9/F9b timerController review (2026-12-10). F9 findings fixed at 38e2d51; endsAtMs bound closed by F9b (eff54d9, contract 1.5.0); still open: dispose while ringing (check at F12)
metadata:
  type: project
---

**F9 history.** The first review (head 359231d) found two Mediums and a Low. Builder D fixed all three at 38e2d51, re-reviewed 2026-12-10 as PASS WITH NOTES:
- The deadline is now armed only on a state change, at boot or on adoption. A test checks that the display tick never touches it.
- The delay is clamped to [0, 2^31-1], and an early fire re-arms the deadline for the remainder.
- persist runs before the ring callbacks, and the callbacks are in try/catch.

**F9b (eff54d9, reviewed 2026-12-10, PASS WITH NOTES).** This closes the endsAtMs bound. clampRunning in timerMachine rebases a running timer to now + segmentMs when endsAtMs - now > segmentMs + 1000. It runs in restoreTimer (at boot and on adoption) and on tick. The clamp is idempotent and adoption never writes back, so tabs cannot ping-pong writes. The guard caps segmentMs at 24 h, which is below 2^31-1, so a timer can't fire early in a loop. Paused timers are bounded by remainingMs <= segmentMs in the guard.
- Info, accepted by the contract: when the clock is set back, the rebase restarts the full segment instead of keeping the real remainder, so the ring can come up to segmentMs late per clock jump.

**Still open.** No one has accepted it as a risk:
- **dispose() while ringing.** It does not silence the alarm, so F12 must call alarm.silence when the controller is disposed. Check this at the F12 review.

**Why:** alarm reliability is a threat-model asset (design section 8), and ADR 0002 is its mitigation.
**How to apply:** at F12, verify that dispose silences the alarm. If F9b is not merged, the endsAtMs bound is still open on main. Related: [[scanner-quirks]]
