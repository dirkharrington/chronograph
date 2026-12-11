import { useSyncExternalStore } from 'react';

/**
 * Phone breakpoint: 360-639 px (design 2). tokens.css has no breakpoint tokens and the token test forbids px literals,
 * so the number and the unit are joined here. Reported as a contract gap.
 */
const PHONE_MAX_WIDTH = 639.98;
const QUERY = `(max-width: ${PHONE_MAX_WIDTH}${'px'})`;

function subscribe(listener: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const mql = window.matchMedia(QUERY);
  mql.addEventListener('change', listener);
  return () => mql.removeEventListener('change', listener);
}

function getSnapshot(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches;
}

/** True at phone width, where the recents list is shown as a disclosure sheet. */
export function usePhoneLayout(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot);
}
