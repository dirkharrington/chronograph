/** The part of the vite-plugin-pwa virtual module that usePwaStatus uses (same shape as vite-plugin-pwa/react). */
declare module 'virtual:pwa-register/react' {
  import type { Dispatch, SetStateAction } from 'react';
  export function useRegisterSW(options?: {
    onNeedReload?: () => void;
    onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void;
  }): {
    offlineReady: [boolean, Dispatch<SetStateAction<boolean>>];
    needRefresh: [boolean, Dispatch<SetStateAction<boolean>>];
    updateServiceWorker: (reloadPage?: boolean) => Promise<void>;
  };
}
