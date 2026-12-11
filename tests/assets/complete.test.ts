/// <reference types="node" />
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { check, type Obj } from './schemaChecker';

/** Asset completeness (F6e): the whole shipped manifest, counts included. */
const REPO = resolve(import.meta.dirname, '../..');
const schema = JSON.parse(readFileSync(join(REPO, 'contracts/assets.schema.json'), 'utf8')) as Obj;

interface Sound {
  readonly kind: string;
  readonly origin: string;
}
interface Background {
  readonly id: string;
  readonly file: string;
  readonly width: number;
  readonly height: number;
}
const manifest = JSON.parse(readFileSync(join(REPO, 'src/assets/manifest.json'), 'utf8')) as {
  sounds: Sound[];
  backgrounds: Background[];
  icons: unknown[];
};

/** Reads the pixel size from a WebP's first chunk: lossy 'VP8 ' frame header, or extended 'VP8X'. */
function webpSize(path: string): { width: number; height: number } {
  const b = readFileSync(path);
  expect(b.toString('ascii', 0, 4), `${path} RIFF`).toBe('RIFF');
  expect(b.toString('ascii', 8, 12), `${path} WEBP`).toBe('WEBP');
  const chunk = b.toString('ascii', 12, 16);
  if (chunk === 'VP8 ') {
    // 3-byte frame tag at 20, start code 9d 01 2a at 23, then 14-bit width and height (little endian).
    expect([...b.subarray(23, 26)], `${path} start code`).toEqual([0x9d, 0x01, 0x2a]);
    return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  }
  expect(chunk, `${path} first chunk`).toBe('VP8X');
  return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
}

describe('complete manifest', () => {
  it('validates against the schema, counts included', () => {
    expect(check(schema, manifest, schema, '$').errors).toEqual([]);
  });

  it('has 7 sounds, all synth and original', () => {
    expect(manifest.sounds).toHaveLength(7);
    for (const s of manifest.sounds) {
      expect(s.kind).toBe('synth');
      expect(s.origin).toBe('original');
    }
  });

  it('has 6-8 backgrounds and at least 3 icons', () => {
    expect(manifest.backgrounds.length).toBeGreaterThanOrEqual(6);
    expect(manifest.backgrounds.length).toBeLessThanOrEqual(8);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
  });

  it('has no sound files shipped', () => {
    const dir = join(REPO, 'src/assets/sounds');
    expect(!existsSync(dir) || readdirSync(dir).length === 0).toBe(true);
  });

  it('each background WebP frame header matches the manifest width and height', () => {
    for (const bg of manifest.backgrounds) {
      expect(webpSize(join(REPO, bg.file)), bg.id).toEqual({ width: bg.width, height: bg.height });
    }
  });
});
