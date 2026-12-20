/**
 * The unprefixed Fullscreen API of one document, injected so the focus view store is testable. Never throws, never
 * rejects. No prefixed (webkit) calls: a browser with only those gets the CSS-only focus view.
 */
export interface FullscreenPort {
  /** doc.fullscreenEnabled === true. False or missing on iPhone Safari and where blocked. */
  available(): boolean;
  /** doc.fullscreenElement is neither null nor undefined. */
  isActive(): boolean;
  /** Requests fullscreen synchronously (it consumes the caller's user activation); true when it fulfils. */
  request(): Promise<boolean>;
  /** When active, exits fullscreen and resolves when it settles; otherwise resolves at once. */
  exit(): Promise<void>;
  /** Adds a 'fullscreenchange' listener; returns the function that removes it. */
  onChange(listener: () => void): () => void;
}

export function createFullscreenPort(
  doc: Pick<Document, 'exitFullscreen' | 'addEventListener' | 'removeEventListener'> & {
    readonly fullscreenEnabled?: boolean;
    readonly fullscreenElement?: Element | null;
    readonly documentElement: Pick<HTMLElement, 'requestFullscreen'>;
  },
): FullscreenPort {
  const available = (): boolean => doc.fullscreenEnabled === true;
  const isActive = (): boolean => doc.fullscreenElement != null;
  return {
    available,
    isActive,
    request() {
      if (!available()) return Promise.resolve(false);
      try {
        // The whole document, so the background photo, toasts and top-layer dialogs stay inside the fullscreen view.
        return doc.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(
          () => true,
          () => false,
        );
      } catch {
        return Promise.resolve(false);
      }
    },
    exit() {
      if (!isActive()) return Promise.resolve();
      try {
        return doc.exitFullscreen().then(
          () => undefined,
          () => undefined,
        );
      } catch {
        return Promise.resolve();
      }
    },
    onChange(listener) {
      doc.addEventListener('fullscreenchange', listener);
      return () => doc.removeEventListener('fullscreenchange', listener);
    },
  };
}
