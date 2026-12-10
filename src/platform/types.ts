export interface Clock {
  now(): number;
}

export interface Scheduler {
  setTimeout(callback: () => void, ms: number): number;
  clearTimeout(handle: number): void;
}

export interface VisibilitySource {
  isVisible(): boolean;
  /** Fires on visibilitychange (to visible), pageshow and window focus. */
  onWake(listener: () => void): () => void;
}

export interface KeyValueBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StorageEventSource {
  /** Subscribes to window 'storage' events; delivers key + newValue. */
  onStorage(listener: (key: string | null, newValue: string | null) => void): () => void;
}

export type IdFactory = () => string; // crypto.randomUUID in production
