import { useEffect, useState } from 'react';
import { useServices } from '../../app/services';
import type { usePwaStatus } from '../../pwa/usePwaStatus';
import { useTimers } from '../../timer/useTimer';
import styles from './Toasts.module.css';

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
  const idle = useTimers().timers.length === 0;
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
