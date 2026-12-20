# ADR 0002: Timer accuracy (end timestamp, injected clock, separate deadline timeout)

- Status: Proposed (agreed in principle in PLAN.md "How the timer stays accurate")
- Date: 2026-12-10

## Context

A countdown must ring on time and show the right time left:
- when the tab is in the background (browsers throttle timers in hidden tabs; Chrome's "intensive throttling" runs
  *chained* timers only once a minute after a page has been hidden for 5 minutes),
- after the device sleeps,
- after a reload or a browser restart (PLAN: "restore a running timer after reload"),
- under test, without real waiting.

## Options

1. **Counter.** Decrement a counter with `setInterval(1000)`. Drifts, stops when throttled or asleep, and is lost on reload. Rejected.
2. **Monotonic clock** (`performance.now()` + `timeOrigin`). Immune to wall-clock changes, but on some platforms it pauses
   during sleep and it can't be persisted across reloads. Rejected as the source of truth.
3. **Wall-clock end timestamp** (`endsAtMs = Date.now() + remaining`), recompute `remaining = endsAtMs - now()` on every tick,
   persist `endsAtMs`. Chosen.
4. **Keep the tab "audible"** by playing silent audio so it isn't throttled. Costs battery, is blocked by autoplay rules and
   looks like abuse. Rejected.
5. **Scheduled system notification** (Notification Triggers / push). Notification Triggers never shipped, and push needs a
   server. Rejected (no backend).

## Decision

- The timer state holds `endsAtMs` (running), `remainingMs` (paused) or `endedAtMs` (ringing), never a counter.
- Time comes from an injected `Clock { now(): number }` and timers from an injected `Scheduler`. Production uses `Date.now`
  and `window.setTimeout`. Unit tests use a fake clock and a manual scheduler. E2E uses Playwright's `page.clock`.
- The controller keeps **two independent timeouts**:
  - **Deadline timeout**: one un-chained `setTimeout(endsAtMs - now)`, re-armed only on state changes. One un-chained timeout
    escapes intensive throttling, so in a hidden tab the ring is late by about 1 s at most (normal hidden-tab throttling).
  - **Display tick**: a chain that fires at the next whole-second boundary of the remaining time
    (`remaining % 1000 || 1000` ms), and only while `document.visibilityState === 'visible'`.
- `visibilitychange` (to visible), `pageshow` and `focus` force an immediate tick, so the right value shows on return from
  sleep and an overdue timer rings at once.
- `remaining = clamp(endsAtMs - now, 0, segmentMs)`. If the wall clock moves backwards, the display never shows more than the
  segment length.
- A running timer is persisted on every state change (not every tick) as `chronograph.active` (see `contracts/storage.schema.json`).
  On boot:
  - `running` with `endsAtMs > now`: resume running.
  - `running` with `endsAtMs <= now` and ended **60 min or less** ago: go to `ringing` with `endedAtMs = endsAtMs` (UI shows "Ended at HH:MM"; since contract 1.7.0 only when the ring starts more than 60 s after the end, the same rule as a live ring that starts late after sleep or throttling: `TimerView.lateRing`, design 3.3).
  - ended more than 60 min ago: go to `idle` and show a dismissable "‘tea’ finished at HH:MM" note (threshold: open question Q5).
  - `paused` and `ringing`: restored as stored.

## Consequences

- Accuracy holds through throttling, sleep and reload. The worst case is "rings as soon as the device wakes". The app can't
  ring while the device sleeps or the browser is closed. That's a stated non-goal.
- Changing the system clock while a timer runs moves the end time with it (wall-clock semantics). Accepted. It's rare and
  the clamp keeps the display sane. **Amended 2026-12-10 (contract 1.5.0, F9 review):** a clock set *back* no longer
  delays the ring without limit. A running timer with `endsAtMs - now > segmentMs + 1000` is rebased to
  `now + segmentMs` at boot, on adoption from another tab and on every tick (design 3.2), so it rings at most one
  segment later; the elapsed part before the change is lost. The same rule bounds a tampered stored `endsAtMs`. A clock
  set *forward* still makes the timer ring early (unchanged).
- All timing logic is pure (`timerReducer`) or uses injected dependencies, so the 100% coverage target is reachable without
  real waits.
- **Amended 2026-12-20 (contract 2.0.0, B16, ADR 0012):** the two timeouts serve the whole set of up to 4 timers: one
  deadline at the earliest `endsAtMs` and one display tick at the nearest whole-second boundary of any running timer. When
  a deadline rings one timer, the next deadline is armed from that callback, so the chain grows by one. It also grows
  when a deadline fires with nothing to ring and re-arms: the clamp to 2^31 - 1 ms, or another tab that already stopped
  or moved that timer. Chrome's intensive throttling needs a chain count of 5 or more, a page hidden for over 5 min and
  30 s of silence ([Chrome 88](https://developer.chrome.com/blog/timer-throttling-in-chrome-88)). Once a timer rings, the
  page is audible and exempt. So in the usual case (up to 4 rings, the first making the page audible) later rings are
  as punctual as the first. The worst case is a hidden, silent tab after 5 or more re-arms with nothing rung (rings
  stopped elsewhere, or edits from another tab): a later ring can then be up to about 1 min late. The wake tick still
  rings it at once on return, and a ring more than 60 s late shows "Ended at". Accepted. Timers are stored in
  `chronograph.timers`.
- Two tabs on the same origin share `chronograph.active` through the `storage` event. They show the same timer, and Stop in
  one stops the other (ADR 0003).
