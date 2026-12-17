import { remainingMs, type TimerState } from '../domain/timerMachine';
import type { Clock, Scheduler, VisibilitySource } from '../platform/types';
import type { TimerController } from '../timer/timerController';

/** Eighths of the current segment left, 8 = full ring. */
export type TabIconStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type TabIcon = 'idle' | 'alert' | TabIconStep;
/** null = no badge (clearAppBadge); 'flag' = setAppBadge() with no argument; number = setAppBadge(n). */
export type TabBadge = number | 'flag' | null;
export interface TabIndicator {
  readonly icon: TabIcon;
  readonly badge: TabBadge;
}
/** Progress-only updates happen at most this often (design 3.16.2). */
export const TAB_INDICATOR_INTERVAL_MS = 10_000;

const MINUTE_MS = 60_000;

export function tabIndicatorFor(state: TimerState, now: number): TabIndicator {
  if (state.status === 'idle') return { icon: 'idle', badge: null };
  if (state.status === 'ringing') return { icon: 'alert', badge: 'flag' };
  const r = remainingMs(state, now);
  const s = state.segmentMs;
  const raw = s > 0 ? Math.ceil((8 * r) / s) : 8;
  const icon = Math.min(Math.max(raw, 1), 8) as TabIconStep;
  return { icon, badge: Math.max(1, Math.ceil(r / MINUTE_MS)) };
}

export function tabIconFile(icon: TabIcon): string {
  if (icon === 'idle') return 'favicon.svg';
  if (icon === 'alert') return 'favicon-alert.svg';
  return `favicon-progress-${icon}.svg`;
}

export interface TabIndicatorPort {
  setIcon(file: string): void;
  setBadge(badge: TabBadge): void;
}

export function createTabIndicatorPort(deps: {
  doc: Pick<Document, 'querySelector'>;
  nav: { setAppBadge?: (contents?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  base: string;
}): TabIndicatorPort {
  const { doc, nav, base } = deps;
  const swallow = (call: () => Promise<void>): void => {
    try {
      call().catch(() => undefined);
    } catch {
      // The badge is decoration; it must never break the app.
    }
  };
  return {
    setIcon(file) {
      try {
        const link = doc.querySelector('link[rel="icon"]');
        const href = `${base}icons/${file}`;
        if (link !== null && link.getAttribute('href') !== href) link.setAttribute('href', href);
      } catch {
        // Ignored: the icon is decoration.
      }
    },
    setBadge(badge) {
      if (badge === null) {
        if (typeof nav.clearAppBadge === 'function') swallow(() => nav.clearAppBadge!());
      } else if (typeof nav.setAppBadge === 'function') {
        swallow(() => (badge === 'flag' ? nav.setAppBadge!() : nav.setAppBadge!(badge)));
      }
    },
  };
}

export function startTabIndicator(deps: {
  timer: Pick<TimerController, 'getSnapshot' | 'subscribe'>;
  clock: Clock;
  scheduler: Scheduler;
  visibility: VisibilitySource;
  port: TabIndicatorPort;
}): () => void {
  const { timer, clock, scheduler, visibility, port } = deps;
  let lastIcon: TabIcon = 'idle';
  let lastBadge: TabBadge | undefined;
  let lastState: TimerState | null = null;
  let handle: number | null = null;

  const disarm = (): void => {
    if (handle !== null) scheduler.clearTimeout(handle);
    handle = null;
  };
  const apply = (): void => {
    disarm();
    const { state } = timer.getSnapshot();
    lastState = state;
    const { icon, badge } = tabIndicatorFor(state, clock.now());
    if (icon !== lastIcon) {
      lastIcon = icon;
      port.setIcon(tabIconFile(icon));
    }
    if (badge !== lastBadge) {
      lastBadge = badge;
      port.setBadge(badge);
    }
    if (state.status === 'running') {
      handle = scheduler.setTimeout(apply, TAB_INDICATOR_INTERVAL_MS);
    }
  };

  apply();
  const unsubscribe = timer.subscribe(() => {
    if (timer.getSnapshot().state !== lastState) apply();
  });
  const unwake = visibility.onWake(apply);
  return () => {
    disarm();
    unsubscribe();
    unwake();
    if (lastIcon !== 'idle') port.setIcon('favicon.svg');
    port.setBadge(null);
  };
}
