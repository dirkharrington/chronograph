import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BREAKPOINTS_PX, MEDIA, useLayout } from './breakpoints';

describe('MEDIA', () => {
  it('equals the design 7.1 table', () => {
    expect(MEDIA).toEqual({
      phone: '(max-width: 639.98px)',
      tablet: '(min-width: 640px) and (max-width: 1023.98px)',
      desktop: '(min-width: 1024px)',
      tabletUp: '(min-width: 640px)',
      belowDesktop: '(max-width: 1023.98px)',
    });
  });

  it('agrees with BREAKPOINTS_PX', () => {
    const { tablet, desktop } = BREAKPOINTS_PX;
    // A sanctioned upper bound is the next layout's start minus 0.02 (design 7.1).
    const below = (n: number): string => (n - 0.02).toFixed(2);
    expect(MEDIA.desktop).toBe(`(min-width: ${desktop}px)`);
    expect(MEDIA.phone).toBe(`(max-width: ${below(tablet)}px)`);
    expect(MEDIA.tabletUp).toBe(`(min-width: ${tablet}px)`);
    expect(MEDIA.belowDesktop).toBe(`(max-width: ${below(desktop)}px)`);
    expect(MEDIA.tablet).toBe(`(min-width: ${tablet}px) and (max-width: ${below(desktop)}px)`);
  });
});

interface FakeList {
  matches: boolean;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
}

/** Returns the lists a subscription was made on, keyed by query (getSnapshot creates throwaway lists too). */
function stubMatchMedia(state: { phone: boolean; desktop: boolean }): {
  subscribed: () => Map<string, FakeList>;
} {
  const all: [string, FakeList][] = [];
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => {
      const list: FakeList = {
        get matches() {
          return query === MEDIA.phone ? state.phone : state.desktop;
        },
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      };
      all.push([query, list]);
      return list;
    }),
  );
  return {
    subscribed: () => new Map(all.filter(([, l]) => l.addEventListener.mock.calls.length > 0)),
  };
}

describe('useLayout', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ['phone', { phone: true, desktop: false }],
    ['tablet', { phone: false, desktop: false }],
    ['desktop', { phone: false, desktop: true }],
  ] as const)('returns %s', (expected, state) => {
    stubMatchMedia({ ...state });
    expect(renderHook(() => useLayout()).result.current).toBe(expected);
  });

  it('re-renders on a change event and unsubscribes on unmount', () => {
    const state = { phone: false, desktop: true };
    const stub = stubMatchMedia(state);
    const { result, unmount } = renderHook(() => useLayout());
    expect(result.current).toBe('desktop');

    const lists = stub.subscribed();
    const phoneList = lists.get(MEDIA.phone) as FakeList;
    const desktopList = lists.get(MEDIA.desktop) as FakeList;
    const listener = phoneList.addEventListener.mock.calls[0]?.[1] as () => void;
    expect(phoneList.addEventListener).toHaveBeenCalledWith('change', listener);
    expect(desktopList.addEventListener).toHaveBeenCalledWith('change', listener);

    state.phone = true;
    state.desktop = false;
    act(() => {
      listener();
    });
    expect(result.current).toBe('phone');

    unmount();
    expect(phoneList.removeEventListener).toHaveBeenCalledWith('change', listener);
    expect(desktopList.removeEventListener).toHaveBeenCalledWith('change', listener);
  });

  it('returns desktop when matchMedia is not a function', () => {
    vi.stubGlobal('matchMedia', undefined);
    const { result, unmount } = renderHook(() => useLayout());
    expect(result.current).toBe('desktop');
    unmount();
  });
});
