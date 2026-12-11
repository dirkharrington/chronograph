/* eslint-disable @typescript-eslint/unbound-method -- store and controller methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useCallback, useSyncExternalStore } from 'react';
import { useServices } from '../app/services';
import type { RecentTimer } from '../domain/recents';
import { useTimerActions } from '../timer/useTimer';

export function useRecents(): {
  readonly items: readonly RecentTimer[];
  remove(id: string): void;
  /** Starts items[index] (0-based) through useTimerActions().start. No-op if out of range. */
  restart(index: number): void;
} {
  const { recents } = useServices();
  const items = useSyncExternalStore(recents.subscribe, recents.getSnapshot);
  const { start } = useTimerActions();
  const restart = useCallback(
    (index: number) => {
      const item = items[index];
      if (item !== undefined) start({ label: item.label, durationSeconds: item.durationSeconds });
    },
    [items, start],
  );
  return { items, remove: (id) => recents.remove(id), restart };
}
