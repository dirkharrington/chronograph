import { useSyncExternalStore } from 'react';

/** Viewport widths in CSS px where a layout starts. Phone is 360..639, tablet 640..1023, desktop 1024 and up. */
export const BREAKPOINTS_PX = { tablet: 640, desktop: 1024 } as const;

/**
 * The sanctioned media queries, exact strings (design 7.1). CSS copies one verbatim; no other module may build a media
 * query. Desktop is the base layout; override downwards.
 */
export const MEDIA = {
  phone: '(max-width: 639.98px)',
  tablet: '(min-width: 640px) and (max-width: 1023.98px)',
  desktop: '(min-width: 1024px)',
  tabletUp: '(min-width: 640px)',
  belowDesktop: '(max-width: 1023.98px)',
} as const;

export type Layout = 'phone' | 'tablet' | 'desktop';

function subscribe(listener: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  // Two lists are enough: tablet is whatever is neither phone nor desktop.
  const lists = [window.matchMedia(MEDIA.phone), window.matchMedia(MEDIA.desktop)];
  for (const mql of lists) mql.addEventListener('change', listener);
  return () => {
    for (const mql of lists) mql.removeEventListener('change', listener);
  };
}

function getSnapshot(): Layout {
  if (typeof window.matchMedia !== 'function') return 'desktop';
  if (window.matchMedia(MEDIA.phone).matches) return 'phone';
  return window.matchMedia(MEDIA.desktop).matches ? 'desktop' : 'tablet';
}

/**
 * Current layout for components whose STRUCTURE differs by layout. Pure styling belongs in CSS with a MEDIA string.
 */
export function useLayout(): Layout {
  return useSyncExternalStore(subscribe, getSnapshot);
}
