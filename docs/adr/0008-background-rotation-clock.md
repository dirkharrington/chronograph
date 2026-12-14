# ADR 0008: Background rotation is derived from a stored anchor time, not a counter

- Status: Proposed (backlog B18, contract 1.12.0)
- Date: 2026-12-13

## Context

B18 rotates the background through the bundled photos every 5, 15 or 60 minutes. It must keep time while the tab is
hidden, pick the right photo after a reload or a wake from sleep, and give every open tab the same photo. Whatever is
stored goes into `chronograph.display` (ADR 0007). Other tabs and later app versions will read it, so the stored shape
is hard to change.

## Options

1. **Stored anchor.** Store `{ intervalMinutes, anchorAtMs, startBackgroundId }` once, when rotation is turned on or
   its interval changes. Every tab computes the photo as a pure function of the clock:
   `photos[(indexOf(start) + floor((now - anchorAtMs) / interval)) mod n]`. Nothing is written as time passes.
2. **Running counter.** Each tab advances a stored index on a timer. Hidden tabs are throttled, so two tabs race to
   write, a sleeping device skips or doubles steps, and storage gets a write every interval.
3. **Wall-clock slots without an anchor** (`floor(now / interval) mod n`). Stateless. But turning rotation on would jump
   to an arbitrary photo, and changing the interval would jump again.

## Decision

Option 1. A pure module (`src/settings/backgroundRotation.ts`, contract 1.12.0) does the maths with floored division
and a non-negative modulo, so a clock earlier than the anchor (clock set back, or an edited value) still gives a valid
photo. The Background component asks for the next boundary (`msUntilNextRotation`, always in 1..interval ms) and
recomputes on that timeout and on every wake. Photos come from `manifest.backgrounds` in manifest order; Plain is not
a manifest background, so it is never in the rotation. `startBackgroundId` is the photo on screen when rotation starts,
so turning it on, or changing the interval, never jumps.

## Consequences

- Tabs agree, because they share the device clock and the stored anchor. A reload or wake shows the right photo at
  once.
- No storage writes while rotating, and no work while hidden: a timeout that fires in a hidden tab does nothing, and
  the wake handler catches up.
- If a later release adds or removes photos, the sequence shifts at that moment. An unknown `startBackgroundId` starts
  from the first photo. That is acceptable for a decorative layer.
- Wrong or edited values can only choose which bundled photo shows. The id is only a lookup key into the manifest,
  never a URL. The interval is an enum, so it can't be zero, and the delay is bounded by the interval, so there is no
  busy loop (T2).
