import { useCallback } from 'react';
import { useServices } from '../app/services';
import type { Clock } from '../platform/types';

/**
 * The platform double-click window. A start from a recent card or a preset chip that follows another one this soon is a
 * double click and is ignored. It is not the controller's 1 s repeat rule: that one only sees the same spec, and a
 * double click rarely lands twice on the same spec. The first click adds a tile, the page below it moves down, and the
 * second click of the pair then lands on whatever slid under the pointer (a different chip or card), which would start
 * a different timer.
 */
export const POINTER_START_REPEAT_MS = 500;

/** When the last card or chip start was attempted, per clock, so cards and chips (separate components) share it. */
const lastPointerStart = new WeakMap<Clock, number>();

/**
 * `allow()` is true for a card or chip start that is not a repeat, and records it. Only the pointer starts of cards and
 * chips use it: the command bar, Alt+digit and Alt+Shift+digit don't move under a pointer and are never delayed.
 * The age test is `age >= 0 && age < window`, so a clock set back (a negative age) never blocks a start.
 */
export function usePointerStartGuard(): () => boolean {
  const { clock } = useServices();
  return useCallback((): boolean => {
    const now = clock.now();
    const last = lastPointerStart.get(clock);
    const age = last === undefined ? Number.POSITIVE_INFINITY : now - last;
    if (age >= 0 && age < POINTER_START_REPEAT_MS) return false;
    lastPointerStart.set(clock, now);
    return true;
  }, [clock]);
}
