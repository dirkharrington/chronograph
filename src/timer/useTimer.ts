/* eslint-disable @typescript-eslint/unbound-method -- store and controller methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useMemo, useSyncExternalStore } from 'react';
import { useServices } from '../app/services';
import { formatDuration } from '../domain/duration';
import type { TimerSpec } from '../domain/timerMachine';
import { timerNames } from '../domain/timerSet';
import type { TimerActions, TimersSnapshot } from './timerController';

/** The current set of timers, re-rendering when something in it changes (at most once per displayed second). */
export function useTimers(): TimersSnapshot {
  const { timer } = useServices();
  return useSyncExternalStore(timer.subscribe, timer.getSnapshot);
}

/** "Added 1 minute" / "Removed 2 minutes" for whole minutes, else "Added 1 min 30 s". Names the requested step. */
function adjustAnnouncement(deltaMs: number, name: string | null): string {
  const verb = deltaMs > 0 ? 'Added' : 'Removed';
  const preposition = deltaMs > 0 ? 'to' : 'from';
  const abs = Math.abs(deltaMs);
  const amount =
    abs % 60_000 !== 0
      ? formatDuration(abs / 1000)
      : `${abs / 60_000} ${abs / 60_000 === 1 ? 'minute' : 'minutes'}`;
  return `${verb} ${amount}${name === null ? '' : ` ${preposition} ${name}`}`;
}

/**
 * Actions announce through the polite live region; start() records the timer in recents only when it started.
 * Announcements are as in 1.21.0 while one timer is set when the action runs; with several, the timer is named
 * (contract 2.0.0, timerNames).
 */
export function useTimerActions(): TimerActions {
  const { timer, recents, announce } = useServices();
  return useMemo<TimerActions>(() => {
    /** The display name of `id` while several timers are set, else null (the 1.21.0 text). */
    const nameOf = (id: string): string | null => {
      const { timers } = timer.getSnapshot();
      return timers.length > 1 ? (timerNames(timers).get(id) ?? null) : null;
    };
    /** Runs `run`, then says "tea paused" with several timers, "Paused" with one (named before: stop removes it). */
    const say = (id: string, verb: string, run: () => void): void => {
      const name = nameOf(id);
      run();
      announce(name === null ? verb : `${name} ${verb.toLowerCase()}`);
    };
    return {
      start(spec: TimerSpec) {
        const result = timer.start(spec);
        if (result.status === 'started') {
          recents.add(spec);
          const length = formatDuration(spec.durationSeconds);
          const count = timer.getSnapshot().timers.length;
          const said = `${spec.label === null ? length : `${spec.label}, ${length}`}, started`;
          announce(count > 1 ? `${said}. ${count} timers.` : said);
        }
        return result;
      },
      pause(id: string) {
        say(id, 'Paused', () => timer.pause(id));
      },
      resume(id: string) {
        say(id, 'Resumed', () => timer.resume(id));
      },
      togglePause(id: string) {
        const wasRunning =
          timer.getSnapshot().timers.find((view) => view.id === id)?.state.status === 'running';
        say(id, wasRunning ? 'Paused' : 'Resumed', () => timer.togglePause(id));
      },
      reset(id: string) {
        say(id, 'Reset', () => timer.reset(id));
      },
      stop(id: string) {
        say(id, 'Stopped', () => timer.stop(id));
      },
      stopRinging: (ids) => timer.stopRinging(ids),
      addMinute: (id) => timer.addMinute(id),
      adjust(id: string, deltaMs: number) {
        const name = nameOf(id);
        const changed = timer.adjust(id, deltaMs);
        if (changed) announce(adjustAnnouncement(deltaMs, name));
        return changed;
      },
      clearLabel(id: string) {
        const name = nameOf(id);
        const changed = timer.clearLabel(id);
        if (changed) announce(name === null ? 'Label cleared' : `${name}: label cleared`);
        return changed;
      },
      dismissMissed: (id) => timer.dismissMissed(id),
    };
  }, [timer, recents, announce]);
}
