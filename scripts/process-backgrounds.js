// Dev-only: turns downloaded original photos into the bundled WebP backgrounds and thumbnails.
// Usage: node scripts/process-backgrounds.js <id>=<input-file>[:crop16x9] ...
// Never imported by src/. Prints one JSON line per image (bytes, size, quality, mean luminance).
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { stdout } from 'node:process';
import sharp from 'sharp';

const OUT = 'src/assets/backgrounds';
const THUMBS = `${OUT}/thumbs`;
const LONG_EDGE = 1920;
const THUMB_EDGE = 320;
// Byte budgets for one background and one thumbnail; encode() lowers the quality until the output fits.
const MAX_BYTES = 500_000;
const MAX_THUMB_BYTES = 40_000;

mkdirSync(THUMBS, { recursive: true });

// Tries qualities from startQuality down to 30 in steps of 5 and keeps the first result within budget, so each
// image gets the highest quality that fits. Throws when even 30 is too big.
async function encode(pipeline, maxBytes, startQuality) {
  for (let q = startQuality; q >= 30; q -= 5) {
    const buf = await pipeline.clone().webp({ quality: q, effort: 6 }).toBuffer(); // sharp strips metadata by default
    if (buf.length <= maxBytes) return { buf, q };
  }
  throw new Error('cannot fit in byte budget');
}

for (const arg of process.argv.slice(2)) {
  const [id, rest] = arg.split('=');
  const crop = rest.endsWith(':crop16x9');
  const input = crop ? rest.slice(0, -':crop16x9'.length) : rest;
  // rotate() with no argument applies the EXIF orientation to the pixels. The metadata is stripped on output, so
  // without this a phone photo would come out sideways.
  let base = sharp(input).rotate();
  // A centred, full-height 16:9 slice, for panoramas that are much wider than 16:9.
  if (crop) {
    // metadata() describes the input file as stored; autoOrient has its size after the rotate() above.
    const { width, height } = (await base.metadata()).autoOrient;
    const w = Math.round((height * 16) / 9);
    // Re-wrapping the cropped buffer makes the main image and the thumbnail both start from the cropped pixels.
    base = sharp(
      await base
        .extract({ left: Math.round((width - w) / 2), top: 0, width: w, height })
        .toBuffer(),
    );
  }
  const main = base
    .clone()
    .resize({ width: LONG_EDGE, height: LONG_EDGE, fit: 'inside', withoutEnlargement: true });
  const { buf, q } = await encode(main, MAX_BYTES, 75);
  const thumb = base.clone().resize({ width: THUMB_EDGE, height: THUMB_EDGE, fit: 'inside' });
  const { buf: tbuf, q: tq } = await encode(thumb, MAX_THUMB_BYTES, 75);
  const meta = await sharp(buf).metadata();
  const { channels } = await sharp(buf).stats();
  const [r, g, b] = channels.map((c) => c.mean);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b; // 0..255, on the sRGB values
  writeFileSync(`${OUT}/${id}.webp`, buf);
  writeFileSync(`${THUMBS}/${id}.webp`, tbuf);
  const sha = (x) => createHash('sha256').update(x).digest('hex');
  stdout.write(
    JSON.stringify({
      id,
      bytes: buf.length,
      sha256: sha(buf),
      width: meta.width,
      height: meta.height,
      quality: q,
      thumbBytes: tbuf.length,
      thumbSha256: sha(tbuf),
      thumbQuality: tq,
      meanLuminance: Math.round(luminance * 10) / 10,
    }) + '\n',
  );
}
