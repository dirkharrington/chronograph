/** How often a visible page re-checks sw.js. */
export const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

export type UpdateTarget = { update(): Promise<unknown> };

/** The browser pieces the watcher touches; injected so tests can fake the clock and the document. */
export type UpdateEnv = {
  readonly doc: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
  readonly win: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  isOnline(): boolean;
  setInterval(fn: () => void, ms: number): number;
  clearInterval(id: number): void;
};

/**
 * Browsers only re-check sw.js on navigation, so a desktop tab or installed window that stays open (or comes back
 * from bfcache) never sees a new build. Ask for a check when the page becomes visible, is restored from bfcache or
 * comes back online, and hourly while visible. Skipped offline; a failed check is swallowed (offline-first).
 * Returns a function that removes the listeners and the interval.
 */
export function watchForUpdates(registration: UpdateTarget, env: UpdateEnv): () => void {
  const check = (): void => {
    if (!env.isOnline()) return;
    registration.update().catch(() => undefined);
  };
  const onVisibility = (): void => {
    if (env.doc.visibilityState === 'visible') check();
  };
  // Only a bfcache restore needs a check here: a normal load already gets the browser's own check.
  const onPageShow = (event: Event): void => {
    if ((event as PageTransitionEvent).persisted) check();
  };
  // Through onVisibility, so a hidden tab never polls.
  const timer = env.setInterval(onVisibility, UPDATE_CHECK_INTERVAL_MS);
  env.doc.addEventListener('visibilitychange', onVisibility);
  env.win.addEventListener('pageshow', onPageShow);
  env.win.addEventListener('online', check);
  return () => {
    env.clearInterval(timer);
    env.doc.removeEventListener('visibilitychange', onVisibility);
    env.win.removeEventListener('pageshow', onPageShow);
    env.win.removeEventListener('online', check);
  };
}

export function browserUpdateEnv(): UpdateEnv {
  return {
    doc: document,
    win: window,
    isOnline: () => navigator.onLine,
    setInterval: (fn, ms) => window.setInterval(fn, ms),
    clearInterval: (id) => {
      window.clearInterval(id);
    },
  };
}
