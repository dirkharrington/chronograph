---
name: b1-adjust-timer-review
description: B1 adjust event (contract 1.10.0, ADR 0006) at 6e6a889 PASS WITH NOTES; reducer fuzz vs v1 guard method; paused-at-0:00 Info
metadata:
  type: project
---

**B1 (feat/b1-adjust-timer 6e6a889, reviewed 2026-12-13, PASS WITH NOTES).** adjustState in src/domain/timerMachine.ts rejects non-safe-integer deltas, no-ops running r=0, idle, ringing, missed; clamps to >=1 s remaining and <=24 h segment. Output always passes the keys.ts v1 guard (segment 1000..86.4M, remainingMs <= segmentMs), and a tick right after never rebases or rings early. Late ring untouched (ringing is a no-op).
- Method: copy timerMachine.ts (no imports) to scratchpad, Node 25 runs .ts; 200k states incl. guard extremes (endsAtMs near 8.64e15, far past, paused 0) x deltas (+-MAX_SAFE, +-1, +-999, random safe ints); re-implement the guard inline. 0 violations.
- Info: paused at 0:00 (reachable: pause after the deadline but before the tick) is NOT a no-op for +1 min; the contract restricts the 0:00 no-op to running. The ring still fires later, so it is user-chosen deferral, not suppression.
- The e2e second page (newPage) is CSP-guarded because fixtures.ts uses context-level exposeBinding/addInitScript.

**Why:** alarm reliability and stored-state integrity are threat-model assets. Related: [[timer-controller-review]]
**How to apply:** Reuse the fuzz harness for any new TimerEvent that writes chronograph.active.
