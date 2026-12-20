import type { AssetManifest } from '../assets/assets';
import type { BackgroundRotation, RotationIntervalMinutes, Settings } from './settingsStore';

/** Offered in Settings in this order; labels "5 min", "15 min", "1 hour". */
export const ROTATION_INTERVALS_MINUTES: readonly [5, 15, 60] = [5, 15, 60];
/** Used when the user picks "Rotate" and no interval was chosen before. */
export const DEFAULT_ROTATION_INTERVAL_MINUTES = 15;

const MS_PER_MINUTE = 60_000;

// Unlike %, the result is never negative, so a clock set earlier than the anchor still selects a valid photo.
const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** Ids of m.backgrounds in manifest order. Plain is not a manifest background, so it is never included. */
export function rotationPhotoIds(m: AssetManifest): readonly string[] {
  return m.backgrounds.map((b) => b.id);
}

/** The background id to display (ADR 0008). Pure, never throws. */
export function shownBackgroundId(
  settings: Pick<Settings, 'backgroundId' | 'rotation'>,
  photoIds: readonly string[],
  now: number,
): string {
  const { rotation } = settings;
  if (rotation === null || photoIds.length === 0) return settings.backgroundId;
  // An unknown start id gives indexOf -1, which becomes the first photo.
  const start = Math.max(0, photoIds.indexOf(rotation.startBackgroundId));
  const k = Math.floor((now - rotation.anchorAtMs) / (rotation.intervalMinutes * MS_PER_MINUTE));
  return photoIds[mod(start + k, photoIds.length)] as string;
}

/** Milliseconds from now to the next photo change: an integer in 1..interval. */
export function msUntilNextRotation(rotation: BackgroundRotation, now: number): number {
  const interval = rotation.intervalMinutes * MS_PER_MINUTE;
  return interval - mod(now - rotation.anchorAtMs, interval);
}

/**
 * The rotation to store when the user picks "Rotate" or changes the interval: the photo on screen stays (from Plain the
 * first photo appears). Null when there are no photos.
 */
export function startRotation(
  shownId: string,
  photoIds: readonly string[],
  intervalMinutes: RotationIntervalMinutes,
  now: number,
): BackgroundRotation | null {
  const first = photoIds[0];
  if (first === undefined) return null;
  return {
    intervalMinutes,
    anchorAtMs: now,
    startBackgroundId: photoIds.includes(shownId) ? shownId : first,
  };
}
