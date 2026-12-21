import type { IdFactory } from '../../platform/types';

/** Deterministic ids: id-1, id-2, ... */
export function createFakeIds(prefix = 'id'): IdFactory {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

/** Deterministic UUID-shaped ids (the shape `chronograph.timers` requires): 10000000-0000-4000-8000-000000000001, ... */
export function createFakeUuids(head = '10000000'): IdFactory {
  let n = 0;
  return () => `${head}-0000-4000-8000-${String(++n).padStart(12, '0')}`;
}
