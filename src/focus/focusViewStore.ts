import type { FullscreenPort } from '../platform/fullscreen';
import type { Clock } from '../platform/types';

/**
 * After a fullscreen exit ends focus view, Esc still means "leave focus view" (a no-op by then) for this long, so a
 * browser that delivers the Esc keydown after its fullscreenchange can't have it stop the timer (design 3.14).
 */
export const FOCUS_VIEW_ESC_GRACE_MS = 1000;

export interface FocusViewSnapshot {
  readonly on: boolean;
  /** True only while on AND the document is fullscreen because this store asked. on && !fullscreen = CSS-only. */
  readonly fullscreen: boolean;
}

export interface FocusViewStore {
  getSnapshot(): FocusViewSnapshot;
  subscribe(listener: () => void): () => void;
  enter(): boolean;
  leave(): boolean;
  keysInFocusView(): boolean;
}

/** In memory only: never stored, never shared between tabs (design 3.14). */
export function createFocusViewStore(deps: {
  fullscreen: FullscreenPort;
  clock: Clock;
}): FocusViewStore {
  const { fullscreen, clock } = deps;
  const listeners = new Set<() => void>();
  let snapshot: FocusViewSnapshot = { on: false, fullscreen: false };
  // True only for a fullscreen this store requested and got, so it never exits one it did not start (design 3.14.2).
  let owned = false;
  // Bumped on every enter, leave and browser exit. A fullscreen request that resolves under an older number is stale:
  // the user already left, so that fullscreen is exited instead of adopted.
  let session = 0;
  let exitedAt: number | null = null;

  const set = (next: FocusViewSnapshot): void => {
    snapshot = next;
    listeners.forEach((l) => l());
  };

  fullscreen.onChange(() => {
    // Only the browser ending our own fullscreen turns focus view off (design 3.14.2, item 6).
    if (!owned || fullscreen.isActive()) return;
    owned = false;
    session += 1;
    exitedAt = clock.now();
    set({ on: false, fullscreen: false });
  });

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    enter() {
      if (snapshot.on) return false;
      session += 1;
      exitedAt = null;
      const mine = session;
      // Notify before requesting fullscreen: the keep-awake listener must ask for the wake lock while the click or
      // keydown activation is still unconsumed (design 3.15.2).
      set({ on: true, fullscreen: false });
      if (fullscreen.available() && !fullscreen.isActive()) {
        void fullscreen.request().then((granted) => {
          if (!granted) return;
          if (mine !== session) {
            void fullscreen.exit();
            return;
          }
          owned = true;
          set({ on: true, fullscreen: true });
        });
      }
      return true;
    },
    leave() {
      if (!snapshot.on) return false;
      session += 1;
      const wasOwned = owned;
      owned = false;
      set({ on: false, fullscreen: false });
      if (wasOwned) void fullscreen.exit();
      return true;
    },
    keysInFocusView: () =>
      snapshot.on ||
      (exitedAt !== null &&
        clock.now() >= exitedAt &&
        clock.now() - exitedAt < FOCUS_VIEW_ESC_GRACE_MS),
  };
}
