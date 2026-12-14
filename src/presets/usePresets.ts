/* eslint-disable @typescript-eslint/unbound-method -- store methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useSyncExternalStore } from 'react';
import { useServices } from '../app/services';
import type { PresetsSnapshot, PresetsStore } from './presetsStore';

export function usePresets(): PresetsSnapshot &
  Pick<PresetsStore, 'add' | 'edit' | 'remove' | 'restoreDefaults'> {
  const { presets } = useServices();
  const snapshot = useSyncExternalStore(presets.subscribe, presets.getSnapshot);
  return {
    ...snapshot,
    add: (spec) => presets.add(spec),
    edit: (id, spec) => presets.edit(id, spec),
    remove: (id) => {
      presets.remove(id);
    },
    restoreDefaults: () => {
      presets.restoreDefaults();
    },
  };
}
