import { addRecent, removeRecent, type RecentTimer } from '../domain/recents';
import type { TimerSpec } from '../domain/timerMachine';
import type { Clock, IdFactory } from '../platform/types';
import type { AppStorage } from '../storage/appStorage';
import { recentsKey } from '../storage/keys';

export interface RecentsStore {
  getSnapshot(): readonly RecentTimer[];
  subscribe(listener: () => void): () => void;
  add(spec: TimerSpec): void;
  remove(id: string): void;
}

export function createRecentsStore(deps: {
  storage: AppStorage;
  clock: Clock;
  newId: IdFactory;
}): RecentsStore {
  const { storage, clock, newId } = deps;
  const listeners = new Set<() => void>();
  let snapshot: readonly RecentTimer[] = storage.read(recentsKey);

  /** Local changes are persisted; changes from another tab are adopted without writing them back. */
  const set = (next: readonly RecentTimer[], persist: boolean): void => {
    snapshot = next;
    if (persist) storage.write(recentsKey, next);
    for (const listener of [...listeners]) listener();
  };

  storage.onExternalChange(recentsKey, (value) => {
    set(value, false);
  });

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    add(spec) {
      set(addRecent(snapshot, spec, clock.now(), newId), true);
    },
    remove(id) {
      const next = removeRecent(snapshot, id);
      if (next !== snapshot) set(next, true);
    },
  };
}
