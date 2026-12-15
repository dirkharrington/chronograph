import {
  deleteTimer,
  pinTimer,
  renameTimer,
  recordStart,
  unpinTimer,
  visibleCards,
  type RecentCard,
  type RecentsLists,
} from '../domain/recents';
import type { TimerSpec } from '../domain/timerMachine';
import type { Clock, IdFactory } from '../platform/types';
import type { AppStorage } from '../storage/appStorage';
import { pinsKey, recentsKey } from '../storage/keys';

export interface RecentsStore {
  getSnapshot(): readonly RecentCard[];
  subscribe(listener: () => void): () => void;
  add(spec: TimerSpec): void;
  remove(id: string): void;
  /** True when it changed something. */
  pin(id: string): boolean;
  /** True when it changed something. */
  unpin(id: string): boolean;
  /** True when it changed something. Writes recents first, then pins, each only if it changed. */
  rename(id: string, label: string | null): boolean;
}

export function createRecentsStore(deps: {
  storage: AppStorage;
  clock: Clock;
  newId: IdFactory;
}): RecentsStore {
  const { storage, clock, newId } = deps;
  const listeners = new Set<() => void>();
  let lists: RecentsLists = { pinned: storage.read(pinsKey), recents: storage.read(recentsKey) };
  let snapshot = visibleCards(lists);

  const adopt = (next: RecentsLists): void => {
    lists = next;
    snapshot = visibleCards(next);
    for (const listener of [...listeners]) listener();
  };

  /**
   * Local change: writes only the lists that changed, the key that gains the timer first (`pinsFirst`), so another
   * tab sees a duplicate (hidden by visibleCards) and never a missing card. Then notifies.
   */
  const commit = (next: RecentsLists, pinsFirst: boolean): void => {
    const previous = lists;
    const writePins = () => {
      if (next.pinned !== previous.pinned) storage.write(pinsKey, next.pinned);
    };
    const writeRecents = () => {
      if (next.recents !== previous.recents) storage.write(recentsKey, next.recents);
    };
    if (pinsFirst) {
      writePins();
      writeRecents();
    } else {
      writeRecents();
      writePins();
    }
    adopt(next);
  };

  /** Changes from another tab are adopted without writing them back. */
  storage.onExternalChange(recentsKey, (recents) => {
    adopt({ pinned: lists.pinned, recents });
  });
  storage.onExternalChange(pinsKey, (pinned) => {
    adopt({ pinned, recents: lists.recents });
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
      const next = recordStart(lists, spec, clock.now(), newId);
      if (next !== lists) commit(next, false);
    },
    remove(id) {
      const next = deleteTimer(lists, id);
      if (next !== lists) commit(next, false);
    },
    pin(id) {
      const next = pinTimer(lists, id);
      if (next === lists) return false;
      commit(next, true);
      return true;
    },
    unpin(id) {
      const next = unpinTimer(lists, id, clock.now());
      if (next === lists) return false;
      commit(next, false);
      return true;
    },
    rename(id, label) {
      const next = renameTimer(lists, id, label);
      if (next === lists) return false;
      commit(next, false);
      return true;
    },
  };
}
