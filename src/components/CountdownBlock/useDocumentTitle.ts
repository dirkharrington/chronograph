import { useEffect, useRef } from 'react';
import { formatClock, toDisplayLabel } from '../../domain/duration';
import type { TimerView } from '../../timer/timerController';

const APP_NAME = 'Chronograph';

/** Title for a running or paused timer (design 2.2); null for idle and ringing. */
export function buildTitle(view: TimerView): string | null {
  const { state } = view;
  if (state.status !== 'running' && state.status !== 'paused') return null;
  const clock = formatClock(view.remainingMs);
  const label = toDisplayLabel(state.timer.label);
  if (state.status === 'running') {
    return label === null ? `${clock} · ${APP_NAME}` : `${clock} · ${label} · ${APP_NAME}`;
  }
  return label === null ? `Paused · ${clock}` : `Paused · ${clock} · ${label}`;
}

/**
 * Writes document.title while running or paused and puts the earlier title back when the timer goes idle or the
 * component unmounts. While ringing it does nothing: the alarm's title flasher owns the title then.
 */
export function useDocumentTitle(view: TimerView): void {
  const saved = useRef<string | null>(null);
  const title = buildTitle(view);
  const ringing = view.state.status === 'ringing';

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
