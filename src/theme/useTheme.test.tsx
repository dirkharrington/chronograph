import { act, renderHook } from '@testing-library/react';
import { useTheme } from './useTheme';

type Listener = () => void;

function stubMatchMedia(initialDark: boolean) {
  let dark = initialDark;
  const listeners = new Set<Listener>();
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query === '(prefers-color-scheme: dark)' && dark;
    },
    addEventListener: (_type: string, l: Listener) => listeners.add(l),
    removeEventListener: (_type: string, l: Listener) => listeners.delete(l),
  }));
  return {
    set(next: boolean) {
      dark = next;
      listeners.forEach((l) => l());
    },
    count: () => listeners.size,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  // The hook writes to the shared document element, so reset it or later tests inherit a theme.
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.style.colorScheme = '';
});

describe('useTheme', () => {
  it('applies an explicit setting to the document', () => {
    stubMatchMedia(true);
    const { result } = renderHook(() => useTheme('light'));
    expect(result.current).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
  });

  it('follows the system and reacts to changes while the setting is system', () => {
    const media = stubMatchMedia(false);
    const { result } = renderHook(() => useTheme('system'));
    expect(result.current).toBe('light');
    act(() => media.set(true));
    expect(result.current).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('re-applies when the setting changes', () => {
    stubMatchMedia(false);
    const { result, rerender } = renderHook(({ s }) => useTheme(s), {
      initialProps: { s: 'light' as 'light' | 'dark' },
    });
    expect(result.current).toBe('light');
    rerender({ s: 'dark' });
    expect(result.current).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('stops listening on unmount', () => {
    const media = stubMatchMedia(false);
    const { unmount } = renderHook(() => useTheme('system'));
    expect(media.count()).toBe(1);
    unmount();
    expect(media.count()).toBe(0);
  });

  it('treats a missing matchMedia as light', () => {
    vi.stubGlobal('matchMedia', undefined);
    const { result, unmount } = renderHook(() => useTheme('system'));
    expect(result.current).toBe('light');
    unmount();
  });
});
