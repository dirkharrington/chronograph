import { vi } from 'vitest';
import type { WakeLockPort } from '../../platform/wakeLock';

export interface FakeWakeLock extends WakeLockPort {
  /** What isHeld() reports; tests set it. */
  held: boolean;
  acquire: ReturnType<typeof vi.fn<() => Promise<boolean>>>;
  release: ReturnType<typeof vi.fn<() => Promise<void>>>;
}

/** A wake lock port with spies. acquire() sets `held` to its result; release() clears it. */
export function createFakeWakeLock(
  options: { readonly result?: boolean; readonly log?: string[] } = {},
): FakeWakeLock {
  const result = options.result ?? true;
  const fake: FakeWakeLock = {
    held: false,
    available: () => true,
    isHeld: () => fake.held,
    acquire: vi.fn(() => {
      options.log?.push('wake.acquire');
      fake.held = result;
      return Promise.resolve(result);
    }),
    release: vi.fn(() => {
      options.log?.push('wake.release');
      fake.held = false;
      return Promise.resolve();
    }),
  };
  return fake;
}
