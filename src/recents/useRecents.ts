/* eslint-disable @typescript-eslint/unbound-method -- store and controller methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useCallback, useSyncExternalStore } from 'react';
import { useServices } from '../app/services';
import { formatDuration, toDisplayLabel } from '../domain/duration';
import type { RecentCard } from '../domain/recents';
import { useTimerActions } from '../timer/useTimer';

export function useRecents(): {
  readonly items: readonly RecentCard[];
  remove(id: string): void;
  /** Starts items[index] (0-based) through useTimerActions().start. No-op if out of range. */
  restart(index: number): void;
  /** Pins or unpins the card; announces "Pinned tea, 4 min" / "Unpinned tea, 4 min" when something changed. */
  togglePin(id: string): void;
} {
  const { recents, announce } = useServices();
  const items = useSyncExternalStore(recents.subscribe, recents.getSnapshot);
  const { start } = useTimerActions();
  const restart = useCallback(
    (index: number) => {
      const item = items[index];
      if (item !== undefined) start({ label: item.label, durationSeconds: item.durationSeconds });
    },
    [items, start],
  );
  const togglePin = useCallback(
    (id: string) => {
      const card = items.find((item) => item.id === id);
      if (card === undefined) return;
      const changed = card.pinned ? recents.unpin(id) : recents.pin(id);
      if (!changed) return;
      const label = toDisplayLabel(card.label);
      const length = formatDuration(card.durationSeconds);
      const name = label === null ? length : `${label}, ${length}`;
      announce(`${card.pinned ? 'Unpinned' : 'Pinned'} ${name}`);
    },
    [items, recents, announce],
  );
  return { items, remove: (id) => recents.remove(id), restart, togglePin };
}
