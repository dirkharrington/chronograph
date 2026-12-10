import type { KeyValueBackend, StorageEventSource } from '../platform/types';

export type StorageStatus = 'ok' | 'unavailable';

export interface PersistedKey<T> {
  readonly key: 'chronograph.settings' | 'chronograph.recents' | 'chronograph.active';
  readonly currentVersion: number;
  /** vN -> vN+1, keyed by N. Empty for v1. */
  readonly migrations: Readonly<Record<number, (old: unknown) => unknown>>;
  /** Allow-list guard: returns a NEW object built from known fields only, or null if invalid. */
  readonly decode: (value: unknown) => T | null;
  readonly encode: (value: T) => unknown; // includes { version: currentVersion }
  readonly fallback: T;
}

export interface AppStorage {
  readonly status: StorageStatus;
  /** Never throws. Oversize (> 65_536 chars), unparsable, invalid -> fallback. Newer version -> fallback and key is write-protected. */
  read<T>(key: PersistedKey<T>): T;
  /** Never throws. On failure switches to in-memory mode and status becomes 'unavailable'. Skips write-protected keys. */
  write<T>(key: PersistedKey<T>, value: T): void;
  remove(key: PersistedKey<unknown>): void;
  /** Another tab changed the key; delivers the decoded value (fallback if removed or invalid). */
  onExternalChange<T>(key: PersistedKey<T>, listener: (value: T) => void): () => void;
  subscribeStatus(listener: () => void): () => void;
}

const MAX_STORED_LENGTH = 65_536;
const PROBE_KEY = 'chronograph.probe';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createAppStorage(deps: {
  getBackend: () => KeyValueBackend | null; // may throw SecurityError; caught
  events: StorageEventSource;
}): AppStorage {
  const memory = new Map<string, string>();
  const protectedKeys = new Set<string>();
  const statusListeners = new Set<() => void>();
  let backend: KeyValueBackend | null = null;
  let status: StorageStatus = 'ok';

  function fallToMemory(): void {
    backend = null;
    status = 'unavailable';
    for (const listener of [...statusListeners]) listener();
  }

  try {
    const candidate = deps.getBackend();
    if (candidate === null) {
      fallToMemory();
    } else {
      candidate.setItem(PROBE_KEY, '1');
      candidate.removeItem(PROBE_KEY);
      backend = candidate;
    }
  } catch {
    fallToMemory();
  }

  function getRaw(name: string): string | null {
    if (backend === null) return memory.get(name) ?? null;
    try {
      return backend.getItem(name);
    } catch {
      fallToMemory();
      return null;
    }
  }

  function decodeRaw<T>(key: PersistedKey<T>, raw: string | null): T {
    if (raw === null) {
      protectedKeys.delete(key.key);
      return key.fallback;
    }
    if (raw.length > MAX_STORED_LENGTH) return key.fallback;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return key.fallback;
    }
    if (!isRecord(parsed) || !Number.isInteger(parsed['version'])) return key.fallback;
    let version = parsed['version'] as number;
    if (version > key.currentVersion) {
      protectedKeys.add(key.key);
      return key.fallback;
    }
    protectedKeys.delete(key.key);
    let value: unknown = parsed;
    try {
      while (version < key.currentVersion) {
        const migrate = key.migrations[version];
        if (migrate === undefined) return key.fallback;
        value = migrate(value);
        version += 1;
      }
    } catch {
      return key.fallback;
    }
    return key.decode(value) ?? key.fallback;
  }

  return {
    get status() {
      return status;
    },
    read(key) {
      return decodeRaw(key, getRaw(key.key));
    },
    write(key, value) {
      if (protectedKeys.has(key.key)) return;
      const text = JSON.stringify(key.encode(value));
      if (backend !== null) {
        try {
          backend.setItem(key.key, text);
          return;
        } catch {
          fallToMemory();
        }
      }
      memory.set(key.key, text);
    },
    remove(key) {
      if (protectedKeys.has(key.key)) return;
      memory.delete(key.key);
      if (backend === null) return;
      try {
        backend.removeItem(key.key);
      } catch {
        fallToMemory();
      }
    },
    onExternalChange(key, listener) {
      return deps.events.onStorage((changedKey, newValue) => {
        if (changedKey === null) {
          listener(decodeRaw(key, null));
        } else if (changedKey === key.key) {
          listener(decodeRaw(key, newValue));
        }
      });
    },
    subscribeStatus(listener) {
      statusListeners.add(listener);
      return () => {
        statusListeners.delete(listener);
      };
    },
  };
}
