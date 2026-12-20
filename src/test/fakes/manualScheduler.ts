import type { Scheduler } from '../../platform/types';
import type { FakeClock } from './fakeClock';

interface Pending {
  readonly callback: () => void;
  readonly at: number;
}

/** Fires timeouts only when the test advances time, and moves the clock with it. */
export class ManualScheduler implements Scheduler {
  private nextHandle = 1;
  private readonly pending = new Map<number, Pending>();
  private readonly clock: FakeClock;
  constructor(clock: FakeClock) {
    this.clock = clock;
  }

  setTimeout(callback: () => void, ms: number): number {
    const handle = this.nextHandle++;
    this.pending.set(handle, { callback, at: this.clock.now() + ms });
    return handle;
  }
  clearTimeout(handle: number): void {
    this.pending.delete(handle);
  }
  get pendingCount(): number {
    return this.pending.size;
  }
  advance(ms: number): void {
    const target = this.clock.now() + ms;
    // Fire due callbacks earliest first, setting the clock to each one's due time so the callback sees the right now().
    // The scan restarts after every callback, so a timeout it schedules inside the window fires in the same advance.
    for (;;) {
      let dueHandle: number | null = null;
      let due: Pending | null = null;
      for (const [handle, entry] of this.pending) {
        if (entry.at <= target && (due === null || entry.at < due.at)) {
          dueHandle = handle;
          due = entry;
        }
      }
      if (due === null || dueHandle === null) break;
      this.pending.delete(dueHandle);
      this.clock.set(Math.max(this.clock.now(), due.at));
      due.callback();
    }
    this.clock.set(target);
  }
}
