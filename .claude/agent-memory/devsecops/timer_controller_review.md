---
name: timer-controller-review
description: F9 timerController review (2026-12-10) open reliability items to re-check on re-review and at F12: chained deadline re-arm, setTimeout overflow spin, ring callback order, dispose while ringing
metadata:
  type: project
---

F9 (head 359231d, 2026-12-10) got PASS WITH NOTES. Open items, owner ux-frontend, nobody has accepted them as risks yet:
- M1: `commit()` calls `arm()` on every tick, so the display tick re-arms the deadline every second. The deadline then becomes a *chained* timer, and Chrome's intensive throttling can make the ring up to ~1 min late once a tab has been hidden for more than 5 min. ADR 0002 says "un-chained, re-armed only on state changes".
- M2: `setTimeout(endsAtMs - now)` has no clamp. The activeKey guard allows endsAtMs up to 8.64e15 with no bound against segmentMs, so tampered storage or a clock jump back of more than 24.8 days overflows the int32 delay. The timeout fires at once, tick returns the same state, and arm runs again: a 4 ms spin loop, and the alarm never rings. ASVS 5.1.4.
- L: ring callbacks run before persist and are not wrapped in try/catch. dispose() does not silence a ring that is in progress, so F12 must call alarm.silence when it unmounts.

**Why:** alarm reliability is a threat-model asset (section 8). ADR 0002 is the mitigation.
**How to apply:** on F9 re-review or at F12, check that each item was fixed or explicitly accepted, and by whom. If the clamp recurs elsewhere, propose a lint or test check rather than another note. Related: [[scanner-quirks]]
