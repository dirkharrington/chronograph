import { useEffect, useState } from 'react';
import { useServices } from '../../app/services';
import type { usePwaStatus } from '../../pwa/usePwaStatus';
import { MAX_TIMERS } from '../../domain/timerSet';
import { useTimers } from '../../timer/useTimer';
import styles from './Toasts.module.css';

export const TIMERS_FULL_TEXT = `${String(MAX_TIMERS)} timers are going. Stop one to start another.`;

export type PwaStatus = ReturnType<typeof usePwaStatus>;

/** How long "Ready to work offline" stays (design 2.1). */
export const OFFLINE_READY_MS = 6000;

/**
 * The one `role="status"` region for page notices (design 2.1): "Ready to work offline" once, hiding itself after 6 s,
 * and "New version ready" with Reload and Dismiss, which stays until answered and is shown only while the timer is idle (a reload would drop a running or ringing timer's sound).
 * The region is always mounted so assistive tech sees the text arrive. Offline and storage state are chips in TopBar.
 */
export function Toasts({ pwa }: { readonly pwa: PwaStatus }) {
  const { scheduler } = useServices();
  // The update toast waits until no timer is set: a reload would drop a running or ringing timer's sound.
  const { timers, refusedStarts } = useTimers();
  const idle = timers.length === 0;
  // The refusal count at the last Dismiss or drop below MAX_TIMERS: the toast shows while refusals have grown past it.
  const [clearedAt, setClearedAt] = useState(0);
  if (timers.length < MAX_TIMERS && clearedAt !== refusedStarts) setClearedAt(refusedStarts);
  const showFull = refusedStarts > clearedAt;
  const [offlineSeen, setOfflineSeen] = useState(false);
  const { offlineReady } = pwa;

  useEffect(() => {
    if (!offlineReady || offlineSeen) return;
    const handle = scheduler.setTimeout(() => {
      setOfflineSeen(true);
    }, OFFLINE_READY_MS);
    return () => {
      scheduler.clearTimeout(handle);
    };
  }, [offlineReady, offlineSeen, scheduler]);

  const showOffline = offlineReady && !offlineSeen;
  const showUpdate = pwa.needRefresh && idle;

  return (
    <div role="status" className={styles['region']} data-testid="toasts">
      {showOffline ? (
        <p className={styles['toast']} data-testid="toast-offline-ready">
          Ready to work offline
        </p>
      ) : null}
      {showFull ? (
        <div className={styles['toast']} data-testid="toast-timers-full">
          {/* Keyed by the refusal count: a later refusal remounts the text, so it is spoken again. */}
          <span key={refusedStarts}>{TIMERS_FULL_TEXT}</span>
          <span className={styles['actions']}>
            <button
              type="button"
              className={styles['secondary']}
              aria-label="Dismiss timers message"
              onClick={() => {
                setClearedAt(refusedStarts);
              }}
            >
              Dismiss
            </button>
          </span>
        </div>
      ) : null}
      {showUpdate ? (
        <div className={styles['toast']} data-testid="toast-update">
          <span>New version ready</span>
          <span className={styles['actions']}>
            <button
              type="button"
              className={styles['primary']}
              onClick={() => {
                void pwa.update();
              }}
            >
              Reload
            </button>
            <button
              type="button"
              className={styles['secondary']}
              onClick={() => {
                pwa.dismiss();
              }}
            >
              Dismiss
            </button>
          </span>
        </div>
      ) : null}
    </div>
  );
}
