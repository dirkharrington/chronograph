import { toDisplayLabel } from '../domain/duration';

/** Structurally identical to `Scheduler` in src/platform/types.ts (contracts/modules.md). */
interface Scheduler {
  setTimeout(callback: () => void, ms: number): number;
  clearTimeout(handle: number): void;
}

export interface TitleFlasher {
  /** Alternates document.title between `Time's up: <label>` and the base title every 1000 ms. */
  start(label: string | null): void;
  /** Restores the last title set through setBase. */
  stop(): void;
  setBase(title: string): void;
}

const DEFAULT_BASE = 'Chronograph';
const FLASH_INTERVAL_MS = 1000;

export function createTitleFlasher(deps: {
  doc: Pick<Document, 'title'>;
  scheduler: Scheduler;
}): TitleFlasher {
  const { doc, scheduler } = deps;
  let base = DEFAULT_BASE;
  let alertTitle = '';
  let showingAlert = false;
  let handle: number | null = null;

  const cancel = (): void => {
    if (handle !== null) scheduler.clearTimeout(handle);
    handle = null;
  };

  const tick = (): void => {
    showingAlert = !showingAlert;
    doc.title = showingAlert ? alertTitle : base;
    handle = scheduler.setTimeout(tick, FLASH_INTERVAL_MS);
  };

  return {
    start(label) {
      cancel();
      const safe = toDisplayLabel(label);
      alertTitle = safe === null ? "Time's up" : `Time's up: ${safe}`;
      showingAlert = true;
      doc.title = alertTitle;
      handle = scheduler.setTimeout(tick, FLASH_INTERVAL_MS);
    },
    stop() {
      cancel();
      showingAlert = false;
      doc.title = base;
    },
    setBase(title) {
      base = title;
      if (handle === null || !showingAlert) doc.title = title;
    },
  };
}
