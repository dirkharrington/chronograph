import { act, renderHook, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createFakeFullscreen } from '../test/fakes/fullscreen';
import { createHarness } from '../test/fakes/services';
import { useFocusView } from './useFocusView';

describe('useFocusView', () => {
  it('re-renders with on and fullscreen, and toggle() enters then leaves', async () => {
    const fs = createFakeFullscreen(true);
    const h = createHarness(undefined, { fullscreen: fs });
    const { result } = renderHook(() => useFocusView(), { wrapper: h.Wrapper });
    expect(result.current).toMatchObject({ on: false, fullscreen: false });
    act(() => result.current.toggle());
    expect(result.current.on).toBe(true);
    await act(() => fs.settle(true));
    expect(result.current).toMatchObject({ on: true, fullscreen: true });
    act(() => result.current.toggle());
    expect(result.current).toMatchObject({ on: false, fullscreen: false });
    act(() => result.current.enter());
    expect(result.current.on).toBe(true);
    act(() => result.current.leave());
    expect(result.current.on).toBe(false);
    // Announcements belong to App (design 3.14); the hook alone must announce nothing.
    expect(screen.getByTestId('live-announcer').textContent).toBe('');
  });
});
