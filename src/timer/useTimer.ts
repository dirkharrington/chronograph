/* eslint-disable @typescript-eslint/unbound-method -- store and controller methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useMemo, useSyncExternalStore } from 'react';
import { useServices } from '../app/services';
import { formatDuration } from '../domain/duration';
import type { TimerSpec } from '../domain/timerMachine';
import type { TimerActions, TimerView } from './timerController';

/** The current view, re-rendering at most once per displayed second. */
export function useTimer(): TimerView {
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

/** Actions announce through the polite live region; start() records the timer in recents first. */
export function useTimerActions(): TimerActions {
  const { timer, recents, announce } = useServices();
  return useMemo<TimerActions>(
    () => ({
      start(spec: TimerSpec) {
        recents.add(spec);
        timer.start(spec);
        const length = formatDuration(spec.durationSeconds);
        announce(`${spec.label === null ? length : `${spec.label}, ${length}`}, started`);
      },
      pause() {
        timer.pause();
        announce('Paused');
      },
      resume() {
        timer.resume();
        announce('Resumed');
      },
      togglePause() {
        const wasRunning = timer.getSnapshot().state.status === 'running';
        timer.togglePause();
        announce(wasRunning ? 'Paused' : 'Resumed');
      },
      reset() {
        timer.reset();
        announce('Reset');
      },
      stop() {
        timer.stop();
        announce('Stopped');
      },
      addMinute: () => timer.addMinute(),
      adjust(deltaMs: number) {
        const changed = timer.adjust(deltaMs);
        if (changed) announce(adjustAnnouncement(deltaMs));
        return changed;
      },
      clearLabel() {
        const changed = timer.clearLabel();
        if (changed) announce('Label cleared');
        return changed;
      },
      dismissMissed: () => timer.dismissMissed(),
    }),
    [timer, recents, announce],
  );
}
