interface Sentinel {
  readonly released: boolean;
  release(): Promise<void>;
}

/**
 * A screen wake lock for one navigator, injected so the keep-awake rule is testable. Never throws, never rejects,
 * never logs, never reads the user agent.
 */
export interface WakeLockPort {
  /** typeof nav.wakeLock?.request === 'function'. */
  available(): boolean;
  /** The port keeps a sentinel and its `released` is false (the browser sets it true when the tab is hidden). */
  isHeld(): boolean;
  /**
   * Marks the lock wanted and requests it synchronously (WebKit needs the caller's transient activation). Resolves
   * true when a lock is held, false when it is unavailable, refused, or released again before it was granted.
   */
  acquire(): Promise<boolean>;
  /** Marks the lock unwanted and releases the kept sentinel, if the browser has not already released it. */
  release(): Promise<void>;
}

function safeRelease(sentinel: Sentinel): Promise<void> {
  try {
    return sentinel.release().then(
      () => undefined,
      () => undefined,
    );
  } catch {
    return Promise.resolve();
  }
}

export function createWakeLockPort(nav: {
  readonly wakeLock?: { request(type: 'screen'): Promise<Sentinel> };
}): WakeLockPort {
  // `pending` shares one in-flight request between callers. `wanted` is the latest intent, so a release() that lands
  // while a request is pending is honoured when it fulfils (design 3.15.2, item 4).
  let sentinel: Sentinel | null = null;
  let pending: Promise<boolean> | null = null;
  let wanted = false;

  const available = (): boolean => typeof nav.wakeLock?.request === 'function';
  const isHeld = (): boolean => sentinel !== null && !sentinel.released;

  return {
    available,
    isHeld,
    acquire() {
      wanted = true;
      if (isHeld()) return Promise.resolve(true);
      if (pending) return pending;
      if (!available()) return Promise.resolve(false);
      let request: Promise<Sentinel>;
      try {
        request = (nav.wakeLock as { request(type: 'screen'): Promise<Sentinel> }).request(
          'screen',
        );
      } catch {
        return Promise.resolve(false);
      }
      pending = request.then(
        (granted) => {
          pending = null;
          if (wanted) {
            sentinel = granted;
            return true;
          }
          // Released while the request was pending: hand the lock straight back so none stays held after leaving.
          void safeRelease(granted);
          return false;
        },
        () => {
          pending = null;
          return false;
        },
      );
      return pending;
    },
    release() {
      wanted = false;
      const kept = sentinel;
      sentinel = null;
      // The browser releases the lock itself when the tab is hidden, so a released sentinel needs no second call.
      if (kept === null || kept.released) return Promise.resolve();
      return safeRelease(kept);
    },
  };
}
