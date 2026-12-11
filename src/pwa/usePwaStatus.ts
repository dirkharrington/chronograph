import { useRegisterSW } from 'virtual:pwa-register/react';

export function usePwaStatus(): {
  readonly offlineReady: boolean;
  readonly needRefresh: boolean;
  update(): Promise<void>;
  dismiss(): void;
} {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  return {
    offlineReady,
    needRefresh,
    update: () => updateServiceWorker(true),
    dismiss() {
      setOfflineReady(false);
      setNeedRefresh(false);
    },
  };
}
