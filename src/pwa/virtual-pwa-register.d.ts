/** The part of the vite-plugin-pwa virtual module that usePwaStatus uses (the plugin itself arrives with F20). */
declare module 'virtual:pwa-register/react' {
  import type { Dispatch, SetStateAction } from 'react';
  export function useRegisterSW(): {
    offlineReady: [boolean, Dispatch<SetStateAction<boolean>>];
    needRefresh: [boolean, Dispatch<SetStateAction<boolean>>];
    updateServiceWorker: (reloadPage?: boolean) => Promise<void>;
  };
}
