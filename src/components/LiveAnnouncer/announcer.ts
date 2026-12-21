import { useEffect } from 'react';
import { timerNames } from '../../domain/timerSet';
import type { TimerController } from '../../timer/timerController';

export interface AnnouncerState {
  readonly text: string;
  /** Changes on every announcement, so the same text said twice is announced twice. */
  readonly seq: number;
}

export interface Announcer {
  announce(message: string): void;
  subscribe(listener: () => void): () => void;
  getSnapshot(): AnnouncerState;
}

export function createAnnouncer(): Announcer {
  const listeners = new Set<() => void>();
  let snapshot: AnnouncerState = { text: '', seq: 0 };
  return {
    // A new seq on every call is what lets LiveAnnouncer remount the span, so a repeated message is spoken again.
    announce(message) {
      snapshot = { text: message, seq: snapshot.seq + 1 };
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
  };
}

const ONE_MINUTE_MS = 60_000;
const LONG_TIMER_MS = 120_000;

/** Says "1 minute left" (naming the timers when several are set) once per run of each timer longer than 2 minutes (design 2.1). */
export function useMinuteLeftAnnouncement(
  timer: Pick<TimerController, 'subscribe' | 'getSnapshot'>,
  announce: (message: string) => void,
): void {
  useEffect(() => {
    // Ids whose minute was announced. A timer is re-armed by ringing, by more than a minute left (a restart or +1 min)
    // or by leaving the set, so a later run can announce again.
    const announced = new Set<string>();
    return timer.subscribe(() => {
      const { timers } = timer.getSnapshot();
      for (const id of announced) {
        if (!timers.some((view) => view.id === id)) announced.delete(id);
      }
      const crossed: string[] = [];
      for (const { id, state, remainingMs } of timers) {
        if (state.status === 'ringing' || remainingMs > ONE_MINUTE_MS) {
          announced.delete(id);
        } else if (
          state.status === 'running' &&
          !announced.has(id) &&
          state.segmentMs > LONG_TIMER_MS
        ) {
          announced.add(id);
          crossed.push(id);
        }
      }
      if (crossed.length === 0) return;
      // One message per tick: timers crossing together share it (contract 2.0.0); with one timer set the text is as ever.
      const names = timerNames(timers);
      announce(
        timers.length > 1
          ? `1 minute left: ${crossed.map((id) => names.get(id)).join(', ')}`
          : '1 minute left',
      );
    });
  }, [timer, announce]);
}
