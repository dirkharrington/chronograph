import type { FullscreenPort } from '../../platform/fullscreen';

export interface FakeFullscreen extends FullscreenPort {
  availableValue: boolean;
  active: boolean;
  readonly requests: number;
  readonly exits: number;
  /** Resolves the oldest unsettled request. */
  settle(granted: boolean): Promise<void>;
  /** Fires fullscreenchange listeners. */
  emitChange(): void;
}

/** A fullscreen port with a deferred request, an exit counter and manual change events. */
export function createFakeFullscreen(availableValue = false): FakeFullscreen {
  const listeners = new Set<() => void>();
  const pending: Array<(granted: boolean) => void> = [];
  const fake: FakeFullscreen = {
    availableValue,
    active: false,
    requests: 0,
    exits: 0,
    available: () => fake.availableValue,
    isActive: () => fake.active,
    request() {
      // The counters are readonly for tests; only the fake itself updates them.
      (fake as { requests: number }).requests += 1;
      return new Promise<boolean>((resolve) => pending.push(resolve));
    },
    exit() {
      (fake as { exits: number }).exits += 1;
      fake.active = false;
      return Promise.resolve();
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async settle(granted) {
      const resolve = pending.shift();
      if (granted) fake.active = true;
      resolve?.(granted);
      // Two microtask turns let code awaiting the request resume before the test asserts.
      await Promise.resolve();
      await Promise.resolve();
    },
    emitChange() {
      listeners.forEach((l) => l());
    },
  };
  return fake;
}
