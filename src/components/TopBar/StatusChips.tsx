/* eslint-disable @typescript-eslint/unbound-method -- store methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useId, useSyncExternalStore } from 'react';
import { useServices } from '../../app/services';
import { useOnlineStatus } from '../../pwa/useOnlineStatus';
import styles from './TopBar.module.css';

const NOT_SAVING_DETAIL = "Recent timers and settings won't be kept after you close this tab";

/** Informational chips: Offline (the app still works) and Not saving (storage unavailable). Nothing when both are fine. */
export function StatusChips() {
  const { storage } = useServices();
  const online = useOnlineStatus();
  const storageStatus = useSyncExternalStore(storage.subscribeStatus, () => storage.status);
  const detailId = useId();

  return (
    <div className={styles['chips']}>
      {online ? null : (
        <span className={styles['chip']} data-testid="status-offline">
          Offline · everything still works
        </span>
      )}
      {storageStatus === 'unavailable' ? (
        <span
          className={styles['chip']}
          data-testid="status-storage"
          title={NOT_SAVING_DETAIL}
          aria-describedby={detailId}
        >
          Not saving
          <span id={detailId} className={styles['hidden']}>
            {NOT_SAVING_DETAIL}
          </span>
        </span>
      ) : null}
    </div>
  );
}
