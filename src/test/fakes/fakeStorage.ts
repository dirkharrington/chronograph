import type { KeyValueBackend, StorageEventSource } from '../../platform/types';

/** In-memory localStorage stand-in with switchable failures. */
export class FakeBackend implements KeyValueBackend {
  readonly data = new Map<string, string>();
  failReads = false;
  failWrites = false;
  failRemoves = false;

  getItem(key: string): string | null {
    if (this.failReads) throw new Error('read blocked');
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    // QuotaExceededError is the error a browser throws when the store is full.
    if (this.failWrites) throw new DOMException('quota', 'QuotaExceededError');
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    if (this.failRemoves) throw new Error('remove blocked');
    this.data.delete(key);
  }
}

export class FakeStorageEvents implements StorageEventSource {
  private readonly listeners = new Set<(key: string | null, newValue: string | null) => void>();
  onStorage(listener: (key: string | null, newValue: string | null) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  get listenerCount(): number {
    return this.listeners.size;
  }
  emit(key: string | null, newValue: string | null): void {
    // Iterate a copy so a listener may unsubscribe while the event is being delivered.
    for (const listener of [...this.listeners]) listener(key, newValue);
  }
}
