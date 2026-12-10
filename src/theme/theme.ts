/** Mirrors `ThemeSetting` in src/settings/settingsStore.ts (contracts/modules.md); the types are structurally identical. */
export type ThemeSetting = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export function resolveTheme(setting: ThemeSetting, prefersDark: boolean): ResolvedTheme {
  if (setting === 'system') return prefersDark ? 'dark' : 'light';
  return setting;
}

/** Sets data-theme and style.colorScheme on the root element (CSSOM only, CSP-safe). */
export function applyTheme(root: HTMLElement, theme: ResolvedTheme): void {
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}
