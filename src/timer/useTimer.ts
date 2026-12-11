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
      dismissMissed: () => timer.dismissMissed(),
    }),
    [timer, recents, announce],
  );
}
