import {
  clearRecents,
  deleteTimer,
  pinTimer,
  renameTimer,
  recordStart,
  unpinTimer,
  visibleCards,
  type RecentCard,
  type RecentTimer,
  type SavedTimer,
  type RecentsLists,
} from '../domain/recents';
import type { TimerSpec } from '../domain/timerMachine';
import type { Clock, IdFactory, VisibilitySource } from '../platform/types';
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
  /** True when there is any unpinned recent to clear, shown or hidden. */
  canClear(): boolean;
  /** Removes `chronograph.recents` (pins stay). True when it changed something; never writes. */
  clear(): boolean;
}

/** `current` when both lists hold the same items in the same order, else `fresh`. */
function sameItems<T extends SavedTimer>(
  current: readonly T[],
  fresh: readonly T[],
  withTime: boolean,
): readonly T[] {
  const equal =
    current.length === fresh.length &&
    current.every((item, index) => {
      const other = fresh[index] as T;
      return (
        item.id === other.id &&
        item.label === other.label &&
        item.durationSeconds === other.durationSeconds &&
        (!withTime || timeOf(item) === timeOf(other))
      );
    });
  return equal ? current : fresh;
}

function timeOf(item: SavedTimer): number | undefined {
  // Pinned items carry no time; only recents do, and sameItems asks for it only when comparing recents.
  return (item as Partial<RecentTimer>).lastUsedAtMs;
}

export function createRecentsStore(deps: {
  storage: AppStorage;
  clock: Clock;
  newId: IdFactory;
  /** On wake the store re-reads both keys (a tab that missed a `storage` event); it never writes. */
  visibility?: VisibilitySource;
}): RecentsStore {
  const { storage, clock, newId, visibility } = deps;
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

  /** Wake (B12, Q47): adopt what differs in storage, item by item; equal lists keep their reference. */
  visibility?.onWake(() => {
    const pinned = sameItems(lists.pinned, storage.read(pinsKey), false);
    const recents = sameItems(lists.recents, storage.read(recentsKey), true);
    if (pinned === lists.pinned && recents === lists.recents) return;
    adopt({ pinned, recents });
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
    canClear: () => lists.recents.length > 0,
    clear() {
      const next = clearRecents(lists);
      if (next === lists) return false;
      storage.remove(recentsKey);
      adopt(next);
      return true;
    },
  };
}
