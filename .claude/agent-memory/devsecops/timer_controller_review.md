---
name: timer-controller-review
description: F9 timerController review (2026-12-10). Three findings fixed at 38e2d51; still open: dispose while ringing (check at F12) and no endsAtMs-vs-segmentMs bound in the activeKey guard
metadata:
  type: project
---

**F9 history.** The first review (head 359231d) found two Mediums and a Low. Builder D fixed all three at 38e2d51, re-reviewed 2026-12-10 as PASS WITH NOTES:
- The deadline is now armed only on a state change, at boot or on adoption. A test checks that the display tick never touches it.
- The delay is clamped to [0, 2^31-1], and an early fire re-arms the deadline for the remainder.
- persist runs before the ring callbacks, and the callbacks are in try/catch.

**Still open.** No one has accepted either item as a risk:
- **dispose() while ringing.** It does not silence the alarm, so F12 must call alarm.silence when the controller is disposed. Check this at the F12 review.
- **activeKey guard.** A running endsAtMs is bounded only by 8.64e15, not against now + segmentMs. Since the clamp, a tampered value can no longer spin; it can only delay the ring. Low, ASVS 5.1.4, owner architect (contract rule).

**Why:** alarm reliability is a threat-model asset (design section 8), and ADR 0002 is its mitigation.
**How to apply:** at F12, verify that dispose silences the alarm. If the architect adds the guard bound, drop it from this list. Related: [[scanner-quirks]]
