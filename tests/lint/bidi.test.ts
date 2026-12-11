// Trojan Source guard (ASVS V10.2): no tracked text file may contain a bidirectional control character.
// Local mirror of the bidi step in .github/workflows/team-gates.yml (byte-level pattern, every tracked
// file). This repo has no remote, so CI never runs here; this test is what builders see.
// This file holds no literal bidi character: code points are built at run time from numbers.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..', '..');

// U+202A..U+202E and U+2066..U+2069.
const BIDI_CODE_POINTS: readonly number[] = [
  0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069,
];

// Only these extensions are skipped, by name, never by content: a NUL byte in a .md or .ts must not
// exempt it. Any other extension (or none) is scanned.
const MEDIA_EXTENSIONS: ReadonlySet<string> = new Set([
  '.webp', '.png', '.jpg', '.jpeg', '.gif', '.avif', '.ico',
  '.woff', '.woff2', '.ttf', '.otf', '.mp3', '.ogg', '.wav', '.m4a', '.mp4', '.webm',
]);

// UTF-8 encodings: E2 80 AA-AE and E2 81 A6-A9. Matched on a latin1 view so each byte is one char.
const BIDI_BYTES = /\xE2\x80[\xAA-\xAE]|\xE2\x81[\xA6-\xA9]/;

/** 1-based line numbers (split on LF) of lines containing a bidi character. */
function findBidiLines(bytes: Buffer): number[] {
  const hits: number[] = [];
  bytes
    .toString('latin1')
    .split('\n')
    .forEach((line, i) => {
      if (BIDI_BYTES.test(line)) hits.push(i + 1);
    });
  return hits;
}

function trackedTextFiles(): string[] {
  const out = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 });
  return out
    .toString('utf8')
    .split('\0')
    .filter((f) => f !== '' && !MEDIA_EXTENSIONS.has(extname(f).toLowerCase()));
}

describe('bidi detector self-test', () => {
  it.each(BIDI_CODE_POINTS)('finds U+%d built from an escape', (cp) => {
    const bytes = Buffer.from(`a\nconst s = "x${String.fromCodePoint(cp)}y";\n`, 'utf8');
    expect(findBidiLines(bytes)).toEqual([2]);
  });

  it('covers exactly the nine code points', () => {
    expect(BIDI_CODE_POINTS).toHaveLength(9);
  });

  it('does not flag the escape text itself', () => {
    const text = ['\\u202E', '\\u2066', 'U+202E', '\\u{2069}'].join(' ');
    expect(findBidiLines(Buffer.from(text, 'utf8'))).toEqual([]);
  });

  it('does not flag neighbouring code points or ordinary non-ASCII text', () => {
    const near = [0x2029, 0x202f, 0x2065, 0x206a, 0x200e, 0x200f].map((c) => String.fromCodePoint(c));
    expect(findBidiLines(Buffer.from(`${near.join('')} café 日本`, 'utf8'))).toEqual([]);
  });

  it('scans a .md or .ts file even if it contains a NUL byte', () => {
    expect(MEDIA_EXTENSIONS.has('.md')).toBe(false);
    expect(MEDIA_EXTENSIONS.has('.ts')).toBe(false);
    const bytes = Buffer.concat([Buffer.from([0]), Buffer.from(String.fromCodePoint(0x202e), 'utf8')]);
    expect(findBidiLines(bytes)).toEqual([1]);
  });
});

describe('tracked files', () => {
  it('contain no bidirectional control characters', () => {
    const files = trackedTextFiles();
    expect(files.length).toBeGreaterThan(0);
    const findings: string[] = [];
    for (const f of files) {
      let bytes: Buffer;
      try {
        bytes = readFileSync(resolve(ROOT, f));
      } catch (e) {
        // Tracked but deleted in the working tree: nothing to scan.
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') continue;
        throw e;
      }
      for (const line of findBidiLines(bytes)) findings.push(`${f}:${line}`);
    }
    expect(findings, 'bidi control characters found (use escapes such as \\u202E)').toEqual([]);
  });

  it('skips media by extension only', () => {
    const files = trackedTextFiles();
    expect(files.some((f) => f.endsWith('.webp'))).toBe(false);
    expect(files).toContain('package.json');
  });
});
