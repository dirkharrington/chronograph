---
name: synth-bounds-review
description: F7c synth bounds test (src/audio/synth.test.ts boundViolations/envelopeAt): what its envelope model assumes and where a non-tone() recipe could slip past
metadata:
  type: project
---

F7c (570d34a, reviewed 2026-12-10, PASS WITH NOTES) closed the F6b Info note. The test's envelope model is right for recipes built only from `tone()`: the ramp formulas match Web Audio, the gain counts as 0 outside its first and last event (which is correct because tone() starts and stops the oscillator at exactly those times), and every recipe start is a whole millisecond, so the 1 ms grid lands on each attack peak.

Open Low/Info items (not fixed, no ASVS control, audio-safety quality only):
- The model trusts tone()'s structure. A recipe that calls createGain/createOscillator directly can pass while clipping. Examples: a gain with no automation (Web Audio default 1, but the model counts 0), setValueAtTime alone (the browser holds the value, the model counts only the event instant), an oscillator wired straight to the destination, or a gain held after its last event while its oscillator keeps playing. Owner ux-frontend. Fix: assert that each recipe gain has exactly the set/linear/exp shape with its oscillator's start/stop on the first and last event, or model holds and defaults from the oscillator's start/stop.
- The 1 ms grid can miss up to about 5% of a peak if a future startS is not a whole millisecond (the attack slope is peak/10 ms). Fix: also evaluate the sum at every event time.
- Fail-closed: frequency/detune automation throws in the fake, so it cannot slip through silently.

If a raw-node recipe ever appears in synthRecipes.ts, raise the first item to Medium.
