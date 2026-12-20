// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SCRIPT = resolve(import.meta.dirname, '../../scripts/process-backgrounds.js');
const RED = { r: 200, g: 0, b: 0 };
const GREEN = { r: 0, g: 200, b: 0 };

let dir = '';
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'process-backgrounds-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** A 1600 x 400 panorama as a viewer sees it: green in the middle 16:9, red on both sides. */
const panorama = () =>
  sharp({ create: { width: 1600, height: 400, channels: 3, background: RED } }).composite([
    {
      input: { create: { width: 712, height: 400, channels: 3, background: GREEN } },
      left: 444,
      top: 0,
    },
  ]);

describe('process-backgrounds :crop16x9', () => {
  it.each([
    ['upright pixels', 1, 0],
    // Orientation 6 tells a viewer to turn the stored pixels a quarter clockwise, so they are stored turned back.
    ['pixels stored sideways with an EXIF orientation', 6, 270],
  ])('keeps the centre 16:9 slice: %s', async (_name, orientation, storedTurn) => {
    const input = join(dir, 'in.png');
    const pixels = await panorama().png().toBuffer();
    await sharp(pixels).rotate(storedTurn).withMetadata({ orientation }).png().toFile(input);

    // The script writes below its working directory, so the repository's own photos are never touched.
    execFileSync(process.execPath, [SCRIPT, `pano=${input}:crop16x9`], { cwd: dir, stdio: 'pipe' });

    for (const file of ['pano.webp', 'thumbs/pano.webp']) {
      const { data, info } = await sharp(join(dir, 'src/assets/backgrounds', file))
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect(info.width / info.height, `${file} shape`).toBeCloseTo(16 / 9, 1);
      const row = Math.floor(info.height / 2) * info.width;
      for (const x of [4, Math.floor(info.width / 2), info.width - 5]) {
        const at = (row + x) * info.channels;
        expect(data[at + 1], `${file} green at ${String(x)}`).toBeGreaterThan(150);
        expect(data[at], `${file} red at ${String(x)}`).toBeLessThan(60);
      }
    }
  });
});
