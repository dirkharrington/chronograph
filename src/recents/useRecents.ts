/* eslint-disable @typescript-eslint/unbound-method -- store and controller methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useCallback, useSyncExternalStore } from 'react';
import { useServices } from '../app/services';
import { formatDuration, toDisplayLabel } from '../domain/duration';
import { recentKey, type RecentCard } from '../domain/recents';
import { useTimerActions } from '../timer/useTimer';

export type RenameResult = 'renamed' | 'merged' | 'unchanged';

function cardName(label: string | null, durationSeconds: number): string {
  const name = toDisplayLabel(label);
  const length = formatDuration(durationSeconds);
  return name === null ? length : `${name}, ${length}`;
}

export function useRecents(): {
  readonly items: readonly RecentCard[];
  remove(id: string): void;
  /** Starts items[index] (0-based) through useTimerActions().start. No-op if out of range. */
  restart(index: number): void;
  /** Pins or unpins the card; announces "Pinned tea, 4 min" / "Unpinned tea, 4 min" when something changed. */
  togglePin(id: string): void;
  /** Renames the card; announces "Renamed to tea, 4 min" or "Merged with coffee, 4 min"; nothing when unchanged. */
  rename(id: string, label: string | null): RenameResult;
  /** True while any unpinned recent is stored, shown or hidden. */
  readonly canClear: boolean;
  /** Clears the unpinned recents; announces "Recent timers cleared" and returns true only when something went. */
  clear(): boolean;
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
      announce(
        `${card.pinned ? 'Unpinned' : 'Pinned'} ${cardName(card.label, card.durationSeconds)}`,
      );
    },
    [items, recents, announce],
  );
  const rename = useCallback(
    (id: string, label: string | null): RenameResult => {
      const card = items.find((item) => item.id === id);
      if (card === undefined) return 'unchanged';
      const key = recentKey({ label, durationSeconds: card.durationSeconds });
      const other = items.find((item) => item.id !== id && recentKey(item) === key);
      if (!recents.rename(id, label)) return 'unchanged';
      if (other !== undefined) {
        announce(`Merged with ${cardName(other.label, other.durationSeconds)}`);
        return 'merged';
      }
      announce(`Renamed to ${cardName(label, card.durationSeconds)}`);
      return 'renamed';
    },
    [items, recents, announce],
  );
  const canClear = useSyncExternalStore(recents.subscribe, recents.canClear);
  const clear = useCallback((): boolean => {
    if (!recents.clear()) return false;
    announce('Recent timers cleared');
    return true;
  }, [recents, announce]);
  return { items, canClear, clear, remove: (id) => recents.remove(id), restart, togglePin, rename };
}
