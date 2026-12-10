import type { IdFactory } from '../../platform/types';

/** Deterministic ids: id-1, id-2, ... */
export function createFakeIds(prefix = 'id'): IdFactory {
  let n = 0;
  return () => `${prefix}-${++n}`;
}
