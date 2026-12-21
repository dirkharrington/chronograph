/* eslint-disable @typescript-eslint/unbound-method -- store methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useId, useSyncExternalStore } from 'react';
import { useServices } from '../../app/services';
import { useTimers } from '../../timer/useTimer';
import { useOnlineStatus } from '../../pwa/useOnlineStatus';
import styles from './TopBar.module.css';

const NOT_SAVING_DETAIL = "Recent timers and settings won't be kept after you close this tab";
const NEWER_VERSION_DETAIL =
  "A newer version of Chronograph is open in another tab. Timers here aren't saved.";

/** Informational chips: Offline (the app still works) and Not saving (storage unavailable). Nothing when both are fine. */
export function StatusChips() {
  const { storage } = useServices();
  const online = useOnlineStatus();
  const storageStatus = useSyncExternalStore(storage.subscribeStatus, () => storage.status);
  const { newerVersionOwnsTimers } = useTimers();
  const detailId = useId();
  // Storage unavailable wins: it is the broader loss; the newer-version text names the other cause.
  const detail = storageStatus === 'unavailable' ? NOT_SAVING_DETAIL : NEWER_VERSION_DETAIL;

  return (
    <div className={styles['chips']}>
      {online ? null : (
        <span className={styles['chip']} data-testid="status-offline">
          Offline · everything still works
        </span>
      )}
      {storageStatus === 'unavailable' || newerVersionOwnsTimers ? (
        <span
          className={styles['chip']}
          data-testid="status-storage"
          title={detail}
          aria-describedby={detailId}
        >
          Not saving
          <span id={detailId} className={styles['hidden']}>
            {detail}
          </span>
        </span>
      ) : null}
    </div>
  );
}
