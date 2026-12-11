/* eslint-disable @typescript-eslint/unbound-method -- store and controller methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useSyncExternalStore } from 'react';
import { useServices } from '../app/services';
import type { Settings } from './settingsStore';

export function useSettings(): {
  readonly settings: Settings;
  update(patch: Partial<Settings>): void;
} {
  const { settings: store } = useServices();
  const settings = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return { settings, update: (patch) => store.update(patch) };
}
