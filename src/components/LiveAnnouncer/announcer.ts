import { useEffect } from 'react';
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

/** Says "1 minute left" once per run of a timer longer than 2 minutes (design 2.1). */
export function useMinuteLeftAnnouncement(
  timer: Pick<TimerController, 'subscribe' | 'getSnapshot'>,
  announce: (message: string) => void,
): void {
  useEffect(() => {
    // Re-armed by idle, ringing or more than a minute left (a restart or +1 min), so a later run can announce again.
    let announced = false;
    return timer.subscribe(() => {
      const { state, remainingMs } = timer.getSnapshot();
      if (state.status === 'idle' || state.status === 'ringing' || remainingMs > ONE_MINUTE_MS) {
        announced = false;
      } else if (state.status === 'running' && !announced && state.segmentMs > LONG_TIMER_MS) {
        announced = true;
        announce('1 minute left');
      }
    });
  }, [timer, announce]);
}
