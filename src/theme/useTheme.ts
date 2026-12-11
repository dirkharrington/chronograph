import { useEffect, useSyncExternalStore } from 'react';
import type { ThemeSetting } from '../settings/settingsStore';
import { applyTheme, resolveTheme, type ResolvedTheme } from './theme';

const QUERY = '(prefers-color-scheme: dark)';

function subscribe(listener: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const mql = window.matchMedia(QUERY);
  mql.addEventListener('change', listener);
  return () => mql.removeEventListener('change', listener);
}

function getSnapshot(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches;
}

/** Subscribes to (prefers-color-scheme: dark) and applies the resolved theme. */
export function useTheme(setting: ThemeSetting): ResolvedTheme {
  const prefersDark = useSyncExternalStore(subscribe, getSnapshot);
  const theme = resolveTheme(setting, prefersDark);
  useEffect(() => {
    applyTheme(document.documentElement, theme);
  }, [theme]);
  return theme;
}
