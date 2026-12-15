/* eslint-disable @typescript-eslint/unbound-method -- store methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useMemo, useSyncExternalStore } from 'react';
import { useServices } from '../app/services';

/** Snapshot plus actions; re-renders when the snapshot changes. Announcements and focus moves are App's (design 3.14). */
export function useFocusView(): {
  readonly on: boolean;
  readonly fullscreen: boolean;
  enter(): void;
  leave(): void;
  toggle(): void;
} {
  const { focusView } = useServices();
  const snapshot = useSyncExternalStore(focusView.subscribe, focusView.getSnapshot);
  const actions = useMemo(
    () => ({
      enter: () => void focusView.enter(),
      leave: () => void focusView.leave(),
      toggle: () => void (focusView.leave() || focusView.enter()),
    }),
    [focusView],
  );
  return { on: snapshot.on, fullscreen: snapshot.fullscreen, ...actions };
}
