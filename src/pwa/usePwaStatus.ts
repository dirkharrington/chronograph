import { useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

/**
 * registerType 'prompt' (ADR 0004). update() reloads THIS tab only (design 3.10): the plugin calls onNeedReload in
 * every tab that saw the waiting worker, so it reloads only when this tab's update() asked for it. In any other tab
 * it just records that the new worker already controls the page; a later update() there reloads directly.
 */
export function usePwaStatus(): {
  readonly offlineReady: boolean;
  readonly needRefresh: boolean;
  update(): Promise<void>;
  dismiss(): void;
} {
  // useRegisterSW reads its options once (first render), so the callback closes over refs, not state.
  const requested = useRef(false);
  const controlling = useRef(false);
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onNeedReload() {
      controlling.current = true;
      if (requested.current) {
        window.location.reload();
      }
    },
  });
  return {
    offlineReady,
    needRefresh,
    update() {
      if (controlling.current) {
        window.location.reload();
        return Promise.resolve();
      }
      requested.current = true;
      return updateServiceWorker();
    },
    dismiss() {
      setOfflineReady(false);
      setNeedRefresh(false);
    },
  };
}
