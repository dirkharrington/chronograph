import { describe, expect, it } from 'vitest';
import { manifest } from '../assets/assets';
import {
  DEFAULT_ROTATION_INTERVAL_MINUTES,
  ROTATION_INTERVALS_MINUTES,
  msUntilNextRotation,
  rotationPhotoIds,
  shownBackgroundId,
  startRotation,
} from './backgroundRotation';
import type { BackgroundRotation, RotationIntervalMinutes } from './settingsStore';

const MIN = 60_000;
const IDS = ['a', 'b', 'c'];
const T = 1_000_000_000;
const rot = (over: Partial<BackgroundRotation> = {}): BackgroundRotation => ({
  intervalMinutes: 15,
  anchorAtMs: T,
  startBackgroundId: 'b',
  ...over,
});
const shown = (r: BackgroundRotation | null, now: number, ids = IDS) =>
  shownBackgroundId({ backgroundId: 'fixed', rotation: r }, ids, now);

describe('rotationPhotoIds', () => {
  it('is the manifest photos in order, with no plain', () => {
    expect(rotationPhotoIds(manifest)).toEqual(manifest.backgrounds.map((b) => b.id));
    expect(rotationPhotoIds(manifest)).not.toContain('plain');
  });
});

describe('shownBackgroundId', () => {
  it('steps through the photos at each boundary and wraps', () => {
    const r = rot();
    expect(shown(r, T)).toBe('b');
    expect(shown(r, T + 15 * MIN - 1)).toBe('b');
    expect(shown(r, T + 15 * MIN)).toBe('c');
    expect(shown(r, T + 30 * MIN)).toBe('a');
    expect(shown(r, T + 45 * MIN)).toBe('b');
    expect(shown(r, T - 1)).toBe('a');
    expect(shown(r, T - 15 * MIN - 1)).toBe('c');
  });

  it('shows backgroundId with no rotation or no photos, and counts an unknown start from index 0', () => {
    expect(shown(null, T)).toBe('fixed');
    expect(shown(rot(), T, [])).toBe('fixed');
    expect(shown(rot({ startBackgroundId: 'gone' }), T)).toBe('a');
    expect(shown(rot({ startBackgroundId: 'gone' }), T + 15 * MIN)).toBe('b');
  });
});

describe('msUntilNextRotation', () => {
  const I = 15 * MIN;
  it('counts down to the boundary, returning the full interval exactly on it', () => {
    expect(msUntilNextRotation(rot(), T)).toBe(I);
    expect(msUntilNextRotation(rot(), T + 1)).toBe(I - 1);
    expect(msUntilNextRotation(rot(), T + I - 1)).toBe(1);
    expect(msUntilNextRotation(rot(), T - 1)).toBe(1);
  });

  it('stays an integer in range at the largest anchor', () => {
    const d = msUntilNextRotation(rot({ anchorAtMs: 8.64e15 }), 0);
    expect(Number.isInteger(d)).toBe(true);
    expect(d).toBeGreaterThanOrEqual(1);
    expect(d).toBeLessThanOrEqual(I);
  });
});

describe('properties over seeded random triples', () => {
  it('changes exactly at the boundary and nowhere before it', () => {
    let seed = 12345;
    const next = (): number => {
      seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0;
      return seed / 2 ** 32;
    };
    for (let i = 0; i < 1000; i++) {
      const intervalMinutes = ROTATION_INTERVALS_MINUTES[
        Math.floor(next() * 3)
      ] as RotationIntervalMinutes;
      const n = 1 + Math.floor(next() * 8);
      const ids = Array.from({ length: n }, (_, k) => `p${k}`);
      const r = rot({
        intervalMinutes,
        anchorAtMs: Math.floor(next() * 8.64e15),
        startBackgroundId: ids[Math.floor(next() * n)] as string,
      });
      const now = Math.floor(next() * 8.64e15);
      const delay = msUntilNextRotation(r, now);
      expect(Number.isInteger(delay)).toBe(true);
      expect(delay).toBeGreaterThanOrEqual(1);
      expect(delay).toBeLessThanOrEqual(intervalMinutes * MIN);
      expect(ids).toContain(shown(r, now, ids));
      expect(shown(r, now + delay - 1, ids)).toBe(shown(r, now, ids));
      if (n > 1) expect(shown(r, now + delay, ids)).not.toBe(shown(r, now + delay - 1, ids));
    }
  });
});

describe('startRotation', () => {
  it('anchors at now and keeps the photo on screen', () => {
    const r = startRotation('c', IDS, 5, T);
    expect(r).toEqual({ intervalMinutes: 5, anchorAtMs: T, startBackgroundId: 'c' });
    expect(shown(r, T)).toBe('c');
  });

  it('starts at the first photo from plain or an unknown id, and is null with no photos', () => {
    expect(startRotation('plain', IDS, 15, T)?.startBackgroundId).toBe('a');
    expect(startRotation('gone', IDS, 15, T)?.startBackgroundId).toBe('a');
    expect(startRotation('a', [], 15, T)).toBeNull();
  });
});

describe('constants', () => {
  it('lists 5, 15 and 60 with 15 as the default', () => {
    expect(ROTATION_INTERVALS_MINUTES).toEqual([5, 15, 60]);
    expect(DEFAULT_ROTATION_INTERVAL_MINUTES).toBe(15);
  });
});
