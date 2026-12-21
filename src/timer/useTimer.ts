/* eslint-disable @typescript-eslint/unbound-method -- store and controller methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useMemo, useSyncExternalStore } from 'react';
import { useServices } from '../app/services';
import { formatDuration } from '../domain/duration';
import type { TimerSpec } from '../domain/timerMachine';
import type { TimerActions, TimersSnapshot } from './timerController';

/** The current set of timers, re-rendering when something in it changes (at most once per displayed second). */
export function useTimers(): TimersSnapshot {
  const { timer } = useServices();
  return useSyncExternalStore(timer.subscribe, timer.getSnapshot);
}

/** "Added 1 minute" / "Removed 2 minutes" for whole minutes, else "Added 1 min 30 s". Names the requested step. */
function adjustAnnouncement(deltaMs: number): string {
  const verb = deltaMs > 0 ? 'Added' : 'Removed';
  const abs = Math.abs(deltaMs);
  if (abs % 60_000 !== 0) return `${verb} ${formatDuration(abs / 1000)}`;
  const minutes = abs / 60_000;
  return `${verb} ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}

/**
 * Actions announce through the polite live region; start() records the timer in recents only when it started.
 * Announcements are as in 1.21.0 (the names for several timers come with B16g).
 */
export function useTimerActions(): TimerActions {
  const { timer, recents, announce } = useServices();
  return useMemo<TimerActions>(
    () => ({
      start(spec: TimerSpec) {
        const result = timer.start(spec);
        if (result.status === 'started') {
          recents.add(spec);
          const length = formatDuration(spec.durationSeconds);
          announce(`${spec.label === null ? length : `${spec.label}, ${length}`}, started`);
        }
        return result;
      },
      pause(id: string) {
        timer.pause(id);
        announce('Paused');
      },
      resume(id: string) {
        timer.resume(id);
        announce('Resumed');
      },
      togglePause(id: string) {
        const wasRunning =
          timer.getSnapshot().timers.find((view) => view.id === id)?.state.status === 'running';
        timer.togglePause(id);
        announce(wasRunning ? 'Paused' : 'Resumed');
      },
      reset(id: string) {
        timer.reset(id);
        announce('Reset');
      },
      stop(id: string) {
        timer.stop(id);
        announce('Stopped');
      },
      stopRinging: (ids) => timer.stopRinging(ids),
      addMinute: (id) => timer.addMinute(id),
      adjust(id: string, deltaMs: number) {
        const changed = timer.adjust(id, deltaMs);
        if (changed) announce(adjustAnnouncement(deltaMs));
        return changed;
      },
      clearLabel(id: string) {
        const changed = timer.clearLabel(id);
        if (changed) announce('Label cleared');
        return changed;
      },
      dismissMissed: (id) => timer.dismissMissed(id),
    }),
    [timer, recents, announce],
  );
}
