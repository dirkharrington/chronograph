import type { KeyValueBackend, StorageEventSource } from '../platform/types';

export type StorageStatus = 'ok' | 'unavailable';

/**
 * Invariant in T (`encode` is function-typed), so every AppStorage method that takes a key is generic in T; never widen a
 * parameter to PersistedKey<unknown>.
 */
export interface PersistedKey<T> {
  /**
   * 1.12.0: 'chronograph.display' added (ADR 0007). 1.13.0: 'chronograph.pins' (B4) and 'chronograph.presets' (B7), ADR 0009.
   * 2.0.0: 'chronograph.timers' (B16, ADR 0012).
   */
  readonly key:
    | 'chronograph.settings'
    | 'chronograph.display'
    | 'chronograph.recents'
    | 'chronograph.pins'
    | 'chronograph.presets'
    | 'chronograph.active'
    | 'chronograph.timers';
  readonly currentVersion: number;
  /** vN -> vN+1, keyed by N. Empty for v1. */
  readonly migrations: Readonly<Record<number, (old: unknown) => unknown>>;
  /** Allow-list guard: returns a NEW object built from known fields only, or null if invalid. */
  readonly decode: (value: unknown) => T | null;
  readonly encode: (value: T) => unknown; // includes { version: currentVersion }
  readonly fallback: T;
}

/**
 * Behaviour table: design doc 3.11. In short: any backend failure switches to in-memory mode for the session (the map keeps
 * the last-known raw value of each key); write and remove are gated lazily on the value currently stored; forceRemove is
 * not; encode errors drop the write; throwing listeners are isolated.
 */
export interface AppStorage {
  readonly status: StorageStatus;
  /** Never throws. Oversize (> 65_536 chars), unparsable, invalid or newer version -> fallback. */
  read<T>(key: PersistedKey<T>): T;
  /** Never throws. No-op when the lazy version gate finds a newer version. Encode/stringify errors drop the write. */
  write<T>(key: PersistedKey<T>, value: T): void;
  /** Never throws. No-op when the lazy version gate finds a newer version. Generic: PersistedKey<T> is invariant in T. */
  remove<T>(key: PersistedKey<T>): void;
  /** Never throws. Removes without the version gate. Only for the explicit "Reset saved data" action. */
  forceRemove<T>(key: PersistedKey<T>): void;
  /** 2.0.0. Never throws. True when the value stored right now has a version above currentVersion (the lazy gate as a question). */
  ownedByNewer<T>(key: PersistedKey<T>): boolean;
  /** Another tab changed the key; delivers the decoded value (fallback if removed, invalid or newer). */
  onExternalChange<T>(key: PersistedKey<T>, listener: (value: T) => void): () => void;
  subscribeStatus(listener: () => void): () => void;
}

const MAX_STORED_LENGTH = 65_536;
const PROBE_KEY = 'chronograph.probe';
const KEY_NAMES: ReadonlySet<string> = new Set([
  'chronograph.settings',
  'chronograph.display',
  'chronograph.recents',
  'chronograph.pins',
  'chronograph.presets',
  'chronograph.active',
  'chronograph.timers',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The parsed payload and its integer version, or null for oversize, unparsable or version-less text. */
function parseEnvelope(raw: string): { payload: Record<string, unknown>; version: number } | null {
  if (raw.length > MAX_STORED_LENGTH) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const version = parsed['version'];
  return typeof version === 'number' && Number.isInteger(version)
    ? { payload: parsed, version }
    : null;
}

interface ExternalListener {
  readonly name: string;
  readonly deliver: (raw: string | null) => void;
}

export function createAppStorage(deps: {
  getBackend: () => KeyValueBackend | null; // may throw SecurityError; caught
  events: StorageEventSource;
}): AppStorage {
  /** Last-known raw value of each key; in memory mode this map is the store. Absent = removed, cleared, oversize or never seen. */
  const known = new Map<string, string>();
  const statusListeners = new Set<() => void>();
  const externalListeners = new Set<ExternalListener>();
  let backend: KeyValueBackend | null = null;
  let status: StorageStatus = 'ok';

  function remember(name: string, raw: string | null): void {
    if (raw === null || raw.length > MAX_STORED_LENGTH) known.delete(name);
    else known.set(name, raw);
  }

  function fallToMemory(): void {
    backend = null;
    status = 'unavailable';
    for (const listener of [...statusListeners]) {
      try {
        listener();
      } catch {
        // a throwing listener must not affect the others or the adapter
      }
    }
  }

  // Boot probe: a backend that exists can still reject writes (quota, storage disabled), which getBackend alone would
  // not reveal. Writing and removing a key here sends such a browser to memory mode before the first real write.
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
    if (backend !== null) {
      try {
        const raw = backend.getItem(name);
        remember(name, raw);
        return raw;
      } catch {
        fallToMemory();
      }
    }
    return known.get(name) ?? null;
  }

  function decodeRaw<T>(key: PersistedKey<T>, raw: string | null): T {
    if (raw === null) return key.fallback;
    const envelope = parseEnvelope(raw);
    if (envelope === null || envelope.version > key.currentVersion) return key.fallback;
    let value: unknown = envelope.payload;
    try {
      for (let version = envelope.version; version < key.currentVersion; version += 1) {
        const migrate = key.migrations[version];
        if (migrate === undefined) return key.fallback;
        value = migrate(value);
      }
      return key.decode(value) ?? key.fallback;
    } catch {
      return key.fallback;
    }
  }

  /** Lazy gate: a newer app version owns the key if the value stored right now says so. */
  function ownedByNewerVersion<T>(key: PersistedKey<T>): boolean {
    const raw = getRaw(key.key);
    const envelope = raw === null ? null : parseEnvelope(raw);
    return envelope !== null && envelope.version > key.currentVersion;
  }

  function removeFromStore(name: string): void {
    if (backend !== null) {
      try {
        backend.removeItem(name);
      } catch {
        fallToMemory();
      }
    }
    known.delete(name);
  }

  deps.events.onStorage((changedKey, newValue) => {
    // A null key is the event for another tab calling localStorage.clear(): every key is gone, so each listener
    // receives null and decodes to its fallback.
    if (changedKey === null) {
      known.clear();
      for (const entry of [...externalListeners]) notify(entry, null);
    } else if (KEY_NAMES.has(changedKey)) {
      remember(changedKey, newValue);
      for (const entry of [...externalListeners]) {
        if (entry.name === changedKey) notify(entry, newValue);
      }
    }
  });

  function notify(entry: ExternalListener, raw: string | null): void {
    try {
      entry.deliver(raw);
    } catch {
      // a throwing listener must not affect the others or the adapter
    }
  }

  return {
    get status() {
      return status;
    },
    read(key) {
      return decodeRaw(key, getRaw(key.key));
    },
    write(key, value) {
      let text: string | undefined;
      try {
        text = JSON.stringify(key.encode(value));
      } catch {
        return; // a programming error, not a storage failure: nothing stored, status unchanged
      }
      if (typeof text !== 'string' || ownedByNewerVersion(key)) return;
      if (backend !== null) {
        try {
          backend.setItem(key.key, text);
        } catch {
          fallToMemory();
        }
      }
      remember(key.key, text);
    },
    remove(key) {
      if (ownedByNewerVersion(key)) return;
      removeFromStore(key.key);
    },
    forceRemove(key) {
      removeFromStore(key.key);
    },
    ownedByNewer(key) {
      return ownedByNewerVersion(key);
    },
    onExternalChange(key, listener) {
      const entry: ExternalListener = {
        name: key.key,
        deliver: (raw) => {
          listener(decodeRaw(key, raw));
        },
      };
      externalListeners.add(entry);
      return () => {
        externalListeners.delete(entry);
      };
    },
    subscribeStatus(listener) {
      statusListeners.add(listener);
      return () => {
        statusListeners.delete(listener);
      };
    },
  };
}
