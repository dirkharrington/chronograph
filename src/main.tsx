import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './theme/tokens.css';
import './theme/global.css';
import { App } from './app/App';
import { isFramed } from './app/frameGuard';
import { AppServicesProvider, createBrowserServices } from './app/services';
import { ErrorBoundary } from './components/ErrorBoundary/ErrorBoundary';
import { FramedNotice } from './components/FramedNotice/FramedNotice';
import { usePwaStatus } from './pwa/usePwaStatus';
import { initTheme } from './theme/initTheme';

// Before createRoot, so a user who overrides the system theme sees no flash (design 3.8).
initTheme({
  getItem: (key) => localStorage.getItem(key), // may throw when storage is blocked; initTheme catches it
  prefersDark: () =>
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches,
  root: document.documentElement,
});

const root = document.getElementById('root');
if (root === null) {
  throw new Error('Missing #root element');
}

if (isFramed(window)) {
  // Frame guard (design 3.12, ASVS 14.4.7): no services, storage, audio or SW. The link is built from the app's own
  // origin and base, never from the framing page.
  createRoot(root).render(
    <StrictMode>
      <FramedNotice href={new URL(import.meta.env.BASE_URL, window.location.origin).href} />
    </StrictMode>,
  );
} else {
  const services = createBrowserServices(window);

  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary
        storage={services.storage}
        reload={() => {
          window.location.reload();
        }}
      >
        <AppServicesProvider services={services}>
          <App usePwa={usePwaStatus} />
        </AppServicesProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
}
