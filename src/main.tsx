import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './theme/tokens.css';
import './theme/global.css';
import { App } from './app/App';
import { AppServicesProvider, createBrowserServices } from './app/services';
import { ErrorBoundary } from './components/ErrorBoundary/ErrorBoundary';
import type { PwaStatus } from './components/Toasts/Toasts';
import { initTheme } from './theme/initTheme';

// Before createRoot, so a user who overrides the system theme sees no flash (design 3.8).
initTheme({
  getItem: (key) => localStorage.getItem(key), // may throw when storage is blocked; initTheme catches it
  prefersDark: () =>
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches,
  root: document.documentElement,
});

const root = document.getElementById('root');
if (root === null) {
  throw new Error('Missing #root element');
}

const services = createBrowserServices(window);

// F20 replaces this with usePwaStatus once vite-plugin-pwa provides the virtual module.
const NO_PWA: PwaStatus = {
  offlineReady: false,
  needRefresh: false,
  update: () => Promise.resolve(),
  dismiss: () => undefined,
};
function usePwa(): PwaStatus {
  return NO_PWA;
}

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary
      storage={services.storage}
      reload={() => {
        window.location.reload();
      }}
    >
      <AppServicesProvider services={services}>
        <App usePwa={usePwa} />
      </AppServicesProvider>
    </ErrorBoundary>
  </StrictMode>,
);
