import type { VisibilitySource } from '../platform/types';
import type { WakeLockPort } from '../platform/wakeLock';
import type { FocusViewStore } from './focusViewStore';

/**
 * Holds a screen wake lock exactly while focus view is on and the tab is visible, whatever the timer does. The
 * acquire runs synchronously inside the store's notification, which fires before FocusViewStore.enter() requests
 * fullscreen, so the click or keydown activation is still unconsumed. The result is ignored: no setting, no message.
 * Returns stop(): unsubscribes and releases.
 */
export function startKeepAwake(deps: {
  focusView: FocusViewStore;
  wakeLock: WakeLockPort;
  visibility: VisibilitySource;
}): () => void {
  const { focusView, wakeLock, visibility } = deps;
  let wasOn = focusView.getSnapshot().on;
  if (wasOn) void wakeLock.acquire();

  const unsubscribe = focusView.subscribe(() => {
    const on = focusView.getSnapshot().on;
    if (on === wasOn) return;
    wasOn = on;
    void (on ? wakeLock.acquire() : wakeLock.release());
  });
  const unwake = visibility.onWake(() => {
    if (focusView.getSnapshot().on && visibility.isVisible() && !wakeLock.isHeld())
      void wakeLock.acquire();
  });

  return () => {
    unsubscribe();
    unwake();
    void wakeLock.release();
  };
}
