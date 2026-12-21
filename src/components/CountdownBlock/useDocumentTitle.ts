import { useEffect, useRef } from 'react';
import { formatClock, toDisplayLabel } from '../../domain/duration';
import { leadTimer } from '../../domain/timerSet';
import type { TimerView } from '../../timer/timerController';

const APP_NAME = 'Chronograph';

/**
 * Title for the timers (design 2.2, 3.17.7). One timer: as before. Several: the lead running timer and how many more,
 * `3:12 · rice · +2 more · Chronograph`, or `Paused · 3 timers` when none runs. Null for none and while any rings.
 */
export function buildTitle(timers: readonly TimerView[]): string | null {
  const view = leadTimer(timers);
  if (view === null) return null;
  const { state } = view;
  if (state.status !== 'running' && state.status !== 'paused') return null;
  const clock = formatClock(view.remainingMs);
  const label = toDisplayLabel(state.timer.label);
  if (timers.length > 1) {
    if (state.status === 'paused') return `Paused \u00b7 ${timers.length} timers`;
    const more = `+${timers.length - 1} more`;
    return label === null
      ? `${clock} \u00b7 ${more} \u00b7 ${APP_NAME}`
      : `${clock} \u00b7 ${label} \u00b7 ${more} \u00b7 ${APP_NAME}`;
  }
  if (state.status === 'running') {
    return label === null
      ? `${clock} \u00b7 ${APP_NAME}`
      : `${clock} \u00b7 ${label} \u00b7 ${APP_NAME}`;
  }
  return label === null ? `Paused \u00b7 ${clock}` : `Paused \u00b7 ${clock} \u00b7 ${label}`;
}

/**
 * Writes document.title while a timer runs or is paused and puts the earlier title back when none is set or the
 * component unmounts. While any rings it does nothing: the alarm's title flasher owns the title then.
 */
export function useDocumentTitle(timers: readonly TimerView[]): void {
  const saved = useRef<string | null>(null);
  const title = buildTitle(timers);
  const ringing = leadTimer(timers)?.state.status === 'ringing';

  useEffect(() => {
    if (ringing) return;
    if (title === null) {
      if (saved.current !== null) document.title = saved.current;
      saved.current = null;
      return;
    }
    saved.current ??= document.title;
    document.title = title;
  }, [title, ringing]);

  useEffect(
    () => () => {
      if (saved.current !== null) document.title = saved.current;
      saved.current = null;
    },
    [],
  );
}
