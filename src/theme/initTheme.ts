import type { ThemeSetting } from '../settings/settingsStore';
import { applyTheme, resolveTheme, type ResolvedTheme } from './theme';

const SETTINGS_KEY = 'chronograph.settings';
// The same cap as the storage layer (ADR 0003): an oversized value is discarded before it is parsed.
const MAX_STORED_LENGTH = 65_536;

function isThemeSetting(value: unknown): value is ThemeSetting {
  return value === 'light' || value === 'dark' || value === 'system';
}

/** Reads only `theme` from the stored settings. Anything unreadable or unknown means 'system'. */
function readThemeSetting(getItem: (key: string) => string | null): ThemeSetting {
  try {
    const raw = getItem(SETTINGS_KEY);
    if (raw === null || raw.length > MAX_STORED_LENGTH) return 'system';
    const parsed: unknown = JSON.parse(raw);
    const theme =
      typeof parsed === 'object' && parsed !== null ? (parsed as { theme?: unknown }).theme : null;
    return isThemeSetting(theme) ? theme : 'system';
  } catch {
    return 'system';
  }
}

/**
 * Applies the stored theme synchronously, before React renders, so users who override the system
 * theme see no flash. Called first from main.tsx (no inline script, so the CSP stays strict).
 */
export function initTheme(deps: {
  getItem: (key: string) => string | null; // localStorage.getItem; may throw when storage is blocked
  prefersDark: () => boolean;
  root: HTMLElement;
}): ResolvedTheme {
  const theme = resolveTheme(readThemeSetting(deps.getItem), deps.prefersDark());
  applyTheme(deps.root, theme);
  return theme;
}
