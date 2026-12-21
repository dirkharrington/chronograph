import { remainingMs, type TimerState } from '../domain/timerMachine';
import { leadTimer } from '../domain/timerSet';
import type { Clock, Scheduler, VisibilitySource } from '../platform/types';
import type { ProgressDirection, SettingsStore } from '../settings/settingsStore';
import type { TimerController } from '../timer/timerController';

/**
 * Eighths of the ring drawn, following the progress bar's direction (B20): 'drain' draws the eighths left (8 at the
 * start, 1 until the end); 'fill' draws the eighths elapsed (0 at the start, 7 until the end), so the two mirror each
 * other and each step changes at the same moment.
 */
export type TabIconStep = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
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

export function tabIndicatorFor(
  state: TimerState,
  now: number,
  direction: ProgressDirection,
): TabIndicator {
  if (state.status === 'idle') return { icon: 'idle', badge: null };
  if (state.status === 'ringing') return { icon: 'alert', badge: 'flag' };
  const r = remainingMs(state, now);
  const s = state.segmentMs;
  // Eighths left, rounded up: stays 8 until the first eighth has gone. A zero-length segment counts as 8 left.
  const raw = s > 0 ? Math.ceil((8 * r) / s) : 8;
  const left = Math.min(Math.max(raw, 1), 8);
  const icon = (direction === 'drain' ? left : 8 - left) as TabIconStep;
  // The badge counts whole minutes rounded up and never shows 0 while a timer is still set.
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
  settings: Pick<SettingsStore, 'getSnapshot' | 'subscribe'>;
  clock: Clock;
  scheduler: Scheduler;
  visibility: VisibilitySource;
  port: TabIndicatorPort;
}): () => void {
  const { timer, settings, clock, scheduler, visibility, port } = deps;
  let lastIcon: TabIcon = 'idle';
  // undefined (not null) so the first apply() always pushes a badge, even null.
  let lastBadge: TabBadge | undefined;
  let lastState: TimerState | null = null;
  // The state the icon and badge follow (contract 2.0.0): the lead timer's, or one constant idle state with none.
  const IDLE: TimerState = { status: 'idle' };
  const leadState = (): TimerState => leadTimer(timer.getSnapshot().timers)?.state ?? IDLE;
  let lastDirection: ProgressDirection | null = null;
  let handle: number | null = null;

  const disarm = (): void => {
    if (handle !== null) scheduler.clearTimeout(handle);
    handle = null;
  };
  const apply = (): void => {
    disarm();
    const state = leadState();
    lastState = state;
    lastDirection = settings.getSnapshot().progressDirection;
    const { icon, badge } = tabIndicatorFor(state, clock.now(), lastDirection);
    // Only touch the DOM and badge API when a value changed; apply() also runs on every wake and every 10 s.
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
    if (leadState() !== lastState) apply();
  });
  // Changing the direction in Settings redraws at once; other settings changes are ignored.
  const unsubscribeSettings = settings.subscribe(() => {
    if (settings.getSnapshot().progressDirection !== lastDirection) apply();
  });
  // A background tab's timeouts may be throttled or frozen; redraw as soon as the page wakes.
  const unwake = visibility.onWake(apply);
  return () => {
    disarm();
    unsubscribe();
    unsubscribeSettings();
    unwake();
    if (lastIcon !== 'idle') port.setIcon('favicon.svg');
    port.setBadge(null);
  };
}
