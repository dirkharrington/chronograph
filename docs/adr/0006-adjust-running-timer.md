# ADR 0006: Adjusting a running timer moves the segment with the time left

- Status: Proposed (backlog B1, contract 1.10.0)
- Date: 2026-12-13

## Context

Backlog B1 adds "−1 min" and "+1 min" while a timer is running or paused. The acceptance criteria say the progress bar
"recalculates from the new total and stays between 0 and 100%", the change survives a reload, and remaining time never
drops below 1 s.

The timer state is `running{endsAtMs, segmentMs}` or `paused{remainingMs, segmentMs}` (ADR 0002). `segmentMs` is the
denominator of the progress bar (`progress = 1 - remaining / segmentMs`) and also a safety bound: `remainingMs()`
clamps the time left to `segmentMs`, the storage guard requires `remainingMs <= segmentMs`, and a running timer whose
`endsAtMs - now` exceeds `segmentMs + 1 000` is rebased (design 3.2, T2). Whatever an adjustment does to `segmentMs` is
written to `chronograph.active` and read by other tabs and by older app versions, so it is hard to change later without
a schema version.

## Options

1. **Move the segment with the time left** (`segmentMs += a`, remaining `+= a`). Elapsed time (`segmentMs - remaining`)
   is unchanged; the bar shows elapsed / new total. +1 min moves the bar back a little, −1 min forward.
2. **Start a fresh segment**, as the alert's +1 min does (`segmentMs = remaining'`). The bar jumps to 0% on every
   click, which says the timer restarted when it didn't, and the elapsed time is lost from the display.
3. **Keep `segmentMs` fixed.** +1 min then makes remaining exceed the segment: `remainingMs()` clamps the digits (the
   added minute is invisible until it has passed), the storage guard rejects a paused state, and the tick rebases a
   running one. Breaks three existing invariants.
4. **Keep the bar's fraction fixed** (`segmentMs' = remaining' / (1 - progress)`). The bar never moves on a click, but
   the segment stops meaning anything a user could name, near the end one click inflates it enormously (1 s left of 1
   min, +1 min gives a segment of about an hour), and the 24 h bound becomes hard to reason about.
5. **Store the adjustments separately** (a new field such as `adjustedMs`). Most explicit, but needs `chronograph.active`
   v2, a migration, and older tabs would mis-render. No benefit over option 1 for this feature.

## Decision

Option 1. `adjust(deltaMs)` changes the time left and `segmentMs` by the same applied amount, clamped so the time left
never goes below 1 s (`MIN_ADJUSTED_REMAINING_MS`) and the segment never above 24 h (`MAX_SEGMENT_MS`, the parser's
`MAX_SECONDS`). It applies to running and paused only; idle, ringing and a running timer that has already reached its
end are untouched, and the alert's ringing-only `addMinute` (option 2, correct there because the previous run really
ended) stays as it is. `TimerSpec` is not changed, so recents and Reset keep the duration as started.

## Consequences

- The bar is honest: its filled part is the time that has really passed, and its total is the time the user now
  expects. The small backward move on +1 min is animated by the bar's existing width transition (none under reduced
  motion).
- Every invariant holds without new code paths: `0 <= remaining <= segmentMs`, `1 000 <= segmentMs <= 86 400 000`,
  integers, and a fresh adjusted running state is never rebased. Every stored value already passes the v1 guard, so
  `chronograph.active` stays version 1 with no migration, and an older app in another tab shows it correctly.
- The meaning of the stored `segmentMs` widens to "length of the current segment, including adjustments" (schema
  description, contract 1.10.0). A future feature that needs the adjusted total separately from the elapsed time can
  derive it from `segmentMs`; one that needs the original duration uses `timer.durationSeconds`.
- T2's bound is unchanged: an adjusted ring is never more than 24 h away, the same as a typed timer.
