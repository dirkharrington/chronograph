import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useOnlineStatus } from './useOnlineStatus';
import { usePwaStatus } from './usePwaStatus';

type Options = {
  onNeedReload?: () => void;
  onRegisteredSW?: (url: string, r: ServiceWorkerRegistration | undefined) => void;
};

// Hoisted because the vi.mock factory below runs before this module's imports and still has to reach these.
const sw = vi.hoisted(() => ({
  options: undefined as Options | undefined,
  setOfflineReady: vi.fn(),
  setNeedRefresh: vi.fn(),
  updateServiceWorker: vi.fn(() => Promise.resolve()),
}));

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: (options?: Options) => {
    sw.options = options;
    return {
      offlineReady: [true, sw.setOfflineReady],
      needRefresh: [false, sw.setNeedRefresh],
      updateServiceWorker: sw.updateServiceWorker,
    };
  },
}));

const reload = vi.fn();

beforeEach(() => {
  sw.updateServiceWorker.mockClear();
  reload.mockClear();
  // Replaces location so a reload can be observed instead of navigating.
  vi.stubGlobal('location', { reload });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function fireNeedReload(): void {
  const onNeedReload = sw.options?.onNeedReload;
  if (onNeedReload === undefined) {
    throw new Error('usePwaStatus did not pass onNeedReload');
  }
  onNeedReload();
}

describe('usePwaStatus', () => {
  it('exposes the flags and dismisses both', () => {
    const { result } = renderHook(() => usePwaStatus());
    expect(result.current.offlineReady).toBe(true);
    expect(result.current.needRefresh).toBe(false);
    result.current.dismiss();
    expect(sw.setOfflineReady).toHaveBeenCalledWith(false);
    expect(sw.setNeedRefresh).toHaveBeenCalledWith(false);
  });

  it('does not reload on onNeedReload before update() was called (another tab asked)', () => {
    renderHook(() => usePwaStatus());
    fireNeedReload();
    expect(reload).not.toHaveBeenCalled();
    expect(sw.updateServiceWorker).not.toHaveBeenCalled();
  });

  it('update() then onNeedReload reloads once', async () => {
    const { result } = renderHook(() => usePwaStatus());
    await result.current.update();
    expect(reload).not.toHaveBeenCalled();
    fireNeedReload();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('onNeedReload first, then update() reloads directly without updateServiceWorker', async () => {
    const { result } = renderHook(() => usePwaStatus());
    fireNeedReload();
    await result.current.update();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(sw.updateServiceWorker).not.toHaveBeenCalled();
  });

  it('update() alone calls updateServiceWorker once and does not reload', async () => {
    const { result } = renderHook(() => usePwaStatus());
    await result.current.update();
    expect(sw.updateServiceWorker).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('usePwaStatus update checks', () => {
  const reg = (update: () => Promise<void>) => ({ update }) as unknown as ServiceWorkerRegistration;

  it('checks for updates on visibility after registration, and stops on unmount', () => {
    const update = vi.fn(() => Promise.resolve());
    const { unmount } = renderHook(() => usePwaStatus());
    sw.options?.onRegisteredSW?.('/sw.js', undefined);
    sw.options?.onRegisteredSW?.('/sw.js', reg(update));
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(update).toHaveBeenCalledTimes(1);
    unmount();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('does not listen when the registration arrives after unmount', () => {
    const update = vi.fn(() => Promise.resolve());
    const { unmount } = renderHook(() => usePwaStatus());
    unmount();
    sw.options?.onRegisteredSW?.('/sw.js', reg(update));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(update).not.toHaveBeenCalled();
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
