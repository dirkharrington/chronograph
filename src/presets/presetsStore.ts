import {
  DEFAULT_PRESETS,
  addPreset,
  editPreset,
  removePreset,
  type PresetError,
} from '../domain/presets';
import type { SavedTimer } from '../domain/recents';
import type { TimerSpec } from '../domain/timerMachine';
import type { IdFactory } from '../platform/types';
import type { AppStorage } from '../storage/appStorage';
import { presetsKey } from '../storage/keys';

export interface PresetsSnapshot {
  readonly items: readonly SavedTimer[];
  /** True while chronograph.presets is absent or invalid (items === DEFAULT_PRESETS). */
  readonly isDefault: boolean;
}

export interface PresetsStore {
  getSnapshot(): PresetsSnapshot;
  subscribe(listener: () => void): () => void;
  /** Writes presetsKey on success; returns the error otherwise (nothing written). */
  add(spec: TimerSpec): PresetError | null;
  edit(id: string, spec: TimerSpec): PresetError | null;
  remove(id: string): void;
  /** storage.remove(presetsKey) (gated); items become DEFAULT_PRESETS. No-op while isDefault. */
  restoreDefaults(): void;
}

const snapshotOf = (items: readonly SavedTimer[]): PresetsSnapshot => ({
  items,
  // Identity, not content: storage hands back the fallback object itself when the key is absent or invalid.
  isDefault: items === DEFAULT_PRESETS,
});

export function createPresetsStore(deps: { storage: AppStorage; newId: IdFactory }): PresetsStore {
  const { storage, newId } = deps;
  const listeners = new Set<() => void>();
  let snapshot = snapshotOf(storage.read(presetsKey));

  const adopt = (items: readonly SavedTimer[]): void => {
    snapshot = snapshotOf(items);
    for (const listener of [...listeners]) listener();
  };

  const commit = (items: readonly SavedTimer[]): void => {
    storage.write(presetsKey, items);
    adopt(items);
  };

  /** Changes from another tab are adopted without writing them back. */
  storage.onExternalChange(presetsKey, adopt);

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    add(spec) {
      const next = addPreset(snapshot.items, spec, newId);
      if (typeof next === 'string') return next;
      commit(next);
      return null;
    },
    edit(id, spec) {
      const next = editPreset(snapshot.items, id, spec);
      if (typeof next === 'string') return next;
      commit(next);
      return null;
    },
    remove(id) {
      const next = removePreset(snapshot.items, id);
      if (next !== snapshot.items) commit(next);
    },
    restoreDefaults() {
      if (snapshot.isDefault) return;
      storage.remove(presetsKey);
      adopt(DEFAULT_PRESETS);
    },
  };
}
