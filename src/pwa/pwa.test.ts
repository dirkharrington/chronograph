import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useOnlineStatus } from './useOnlineStatus';
import { usePwaStatus } from './usePwaStatus';

const sw = vi.hoisted(() => ({
  setOfflineReady: vi.fn(),
  setNeedRefresh: vi.fn(),
  updateServiceWorker: vi.fn(() => Promise.resolve()),
}));

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    offlineReady: [true, sw.setOfflineReady],
    needRefresh: [false, sw.setNeedRefresh],
    updateServiceWorker: sw.updateServiceWorker,
  }),
}));

describe('usePwaStatus', () => {
  it('exposes the flags, updates with a reload, and dismisses both', async () => {
    const { result } = renderHook(() => usePwaStatus());
    expect(result.current.offlineReady).toBe(true);
    expect(result.current.needRefresh).toBe(false);
    await result.current.update();
    expect(sw.updateServiceWorker).toHaveBeenCalledWith(true);
    result.current.dismiss();
    expect(sw.setOfflineReady).toHaveBeenCalledWith(false);
    expect(sw.setNeedRefresh).toHaveBeenCalledWith(false);
  });
});

describe('useOnlineStatus', () => {
  it('follows navigator.onLine and the online/offline events, and unsubscribes', () => {
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    const { result, unmount } = renderHook(() => useOnlineStatus());
    expect(result.current).toBe(true);
    onLine.mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(result.current).toBe(false);
    onLine.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(result.current).toBe(true);
    const remove = vi.spyOn(window, 'removeEventListener');
    unmount();
    expect(remove).toHaveBeenCalledWith('online', expect.any(Function));
    expect(remove).toHaveBeenCalledWith('offline', expect.any(Function));
  });
});
