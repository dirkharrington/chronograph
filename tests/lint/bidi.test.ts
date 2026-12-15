// @vitest-environment node
// Trojan Source guard (ASVS V10.2): no tracked text file may contain a bidirectional control character.
// Local mirror of the bidi step in .github/workflows/team-gates.yml (byte-level pattern, every tracked
// file). This repo has no remote, so CI never runs here; this test is what builders see.
// This file holds no literal bidi character: code points are built at run time from numbers.
//
// Two scans: the staged/committed blobs (git ls-files -s + git cat-file --batch), which a local delete,
// edit or skip-worktree cannot hide, and the working-tree copies for early feedback.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..', '..');

// U+202A..U+202E, U+2066..U+2069 (Trojan Source), plus U+200E, U+200F and U+061C (implicit marks).
const BIDI_CODE_POINTS: readonly number[] = [
  0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069, 0x200e, 0x200f, 0x061c,
];

// UTF-8: E2 80 8E/8F/AA-AE, E2 81 A6-A9, D8 9C. Matched on a latin1 view so each byte is one char.
const BIDI_BYTES = /\xE2\x80[\x8E\x8F\xAA-\xAE]|\xE2\x81[\xA6-\xA9]|\xD8\x9C/;

const ascii = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));
const startsWith = (b: Buffer, sig: readonly number[], at = 0): boolean =>
  b.length >= at + sig.length && sig.every((v, i) => b[at + i] === v);

// A media extension is skipped only when the leading bytes are that format's real signature AND a NUL byte
// appears in the first 8000 bytes (the rule of CI's `git grep -I`). Never by name alone, never by a
// NUL byte alone. Anything else with that extension is scanned as text.
const MEDIA_SIGNATURES: Readonly<Record<string, (b: Buffer) => boolean>> = {
  '.webp': (b) => startsWith(b, ascii('RIFF')) && startsWith(b, ascii('WEBP'), 8),
  '.wav': (b) => startsWith(b, ascii('RIFF')) && startsWith(b, ascii('WAVE'), 8),
  '.png': (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  '.ico': (b) => startsWith(b, [0, 0, 1, 0]),
  '.jpg': (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  '.jpeg': (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  '.gif': (b) => startsWith(b, ascii('GIF8')),
  '.avif': (b) =>
    startsWith(b, ascii('ftyp'), 4) &&
    (startsWith(b, ascii('avif'), 8) || startsWith(b, ascii('avis'), 8)),
  '.woff': (b) => startsWith(b, ascii('wOFF')),
  '.woff2': (b) => startsWith(b, ascii('wOF2')),
  '.ttf': (b) => startsWith(b, [0, 1, 0, 0]) || startsWith(b, ascii('true')),
  '.otf': (b) => startsWith(b, ascii('OTTO')),
  '.mp3': (b) =>
    startsWith(b, ascii('ID3')) ||
    (b.length >= 2 && b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0),
  '.ogg': (b) => startsWith(b, ascii('OggS')),
  '.m4a': (b) => startsWith(b, ascii('ftyp'), 4),
  '.mp4': (b) => startsWith(b, ascii('ftyp'), 4),
  '.webm': (b) => startsWith(b, [0x1a, 0x45, 0xdf, 0xa3]),
};

function isRealMedia(path: string, bytes: Buffer): boolean {
  const check = MEDIA_SIGNATURES[extname(path).toLowerCase()];
  return check !== undefined && check(bytes) && bytes.subarray(0, 8000).includes(0);
}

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

/** A UTF-16 BOM hides every bidi byte pattern from a byte scan, so text files must not start with one. */
const hasUtf16Bom = (b: Buffer): boolean =>
  startsWith(b, [0xff, 0xfe]) || startsWith(b, [0xfe, 0xff]);

/** Findings ("label: reason" strings) for one file's bytes; empty for real media. */
function scanBytes(label: string, path: string, bytes: Buffer): string[] {
  if (isRealMedia(path, bytes)) return [];
  const out = findBidiLines(bytes).map((n) => `${label}:${n}`);
  if (hasUtf16Bom(bytes)) out.push(`${label}: UTF-16 byte order mark`);
  return out;
}

/**
 * Environment for every git call: no inherited GIT_* variable (GIT_DIR, GIT_INDEX_FILE and friends would
 * redirect git to the real repository or its index), and no user or system config.
 */
function gitEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(process.env)) if (!k.startsWith('GIT_')) env[k] = v;
  return { ...env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
}

function git(root: string, args: string[], input?: string): Buffer {
  return execFileSync('git', args, {
    cwd: root,
    env: gitEnv(),
    input,
    maxBuffer: 1024 * 1024 * 1024,
  });
}

interface IndexEntry {
  path: string;
  sha: string;
}

function indexEntries(root: string): IndexEntry[] {
  const out = git(root, ['ls-files', '-s', '-z']);
  const entries: IndexEntry[] = [];
  for (const rec of out.toString('utf8').split('\0')) {
    if (rec === '') continue;
    const tab = rec.indexOf('\t');
    const [mode, sha = ''] = rec.slice(0, tab).split(' ');
    if (mode !== '160000') entries.push({ path: rec.slice(tab + 1), sha }); // 160000 = gitlink, no blob
  }
  return entries;
}

/** Blobs of HEAD's tree (empty before the first commit), so `git rm --cached` or a staged revert cannot hide them. */
function headEntries(root: string): IndexEntry[] {
  try {
    git(root, ['rev-parse', '--verify', '-q', 'HEAD']);
  } catch {
    return [];
  }
  const entries: IndexEntry[] = [];
  for (const rec of git(root, ['ls-tree', '-r', '-z', 'HEAD']).toString('utf8').split('\0')) {
    if (rec === '') continue;
    const tab = rec.indexOf('\t');
    const [, type, sha = ''] = rec.slice(0, tab).split(' ');
    if (type === 'blob') entries.push({ path: rec.slice(tab + 1), sha });
  }
  return entries;
}

/** Blob contents by sha, via one `git cat-file --batch` call. */
function readBlobs(root: string, shas: string[]): Map<string, Buffer> {
  const out = git(root, ['cat-file', '--batch'], `${shas.join('\n')}\n`);
  const blobs = new Map<string, Buffer>();
  let pos = 0;
  for (const sha of shas) {
    const nl = out.indexOf(0x0a, pos);
    const [, type, size] = out.toString('latin1', pos, nl).split(' ');
    if (type !== 'blob') throw new Error(`git cat-file: ${sha} is not a readable blob`);
    const start = nl + 1;
    blobs.set(sha, out.subarray(start, start + Number(size)));
    pos = start + Number(size) + 1;
  }
  return blobs;
}

/** Scan the staged and the HEAD copy of every tracked file; a file missing on disk is still scanned. */
function scanIndex(root: string): string[] {
  const labelled = [
    ...indexEntries(root).map((e) => ({ ...e, label: `${e.path} (index)` })),
    ...headEntries(root).map((e) => ({ ...e, label: `${e.path} (HEAD)` })),
  ];
  const blobs = readBlobs(root, [...new Set(labelled.map((e) => e.sha))]);
  return labelled.flatMap((e) => scanBytes(e.label, e.path, blobs.get(e.sha) as Buffer));
}

/** Scan the working-tree copy of every tracked file that exists on disk (the index scan covers the rest). */
function scanDisk(root: string): string[] {
  return indexEntries(root).flatMap((e) => {
    let bytes: Buffer;
    try {
      bytes = readFileSync(resolve(root, e.path));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }
    return scanBytes(`${e.path} (working tree)`, e.path, bytes);
  });
}

const cp = (n: number): string => String.fromCodePoint(n);

/** Throwaway git repo (never the real one) holding the given files, staged but not committed. */
function withTempRepo(files: Record<string, Buffer>, body: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), 'bidi-test-'));
  try {
    git(root, ['init', '-q']);
    for (const [name, bytes] of Object.entries(files)) {
      mkdirSync(dirname(join(root, name)), { recursive: true });
      writeFileSync(join(root, name), bytes);
    }
    git(root, ['add', '-A']);
    body(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

describe('bidi detector self-test', () => {
  it.each(BIDI_CODE_POINTS)('finds code point %d built from an escape', (c) => {
    const bytes = Buffer.from(`a\nconst s = "x${cp(c)}y";\n`, 'utf8');
    expect(findBidiLines(bytes)).toEqual([2]);
  });

  it('covers exactly the twelve code points', () => {
    expect(new Set(BIDI_CODE_POINTS).size).toBe(12);
  });

  it('does not flag the escape text itself', () => {
    const text = ['\\u202E', '\\u2066', 'U+202E', '\\u{2069}', '\\u200E', '\\u061C'].join(' ');
    expect(findBidiLines(Buffer.from(text, 'utf8'))).toEqual([]);
  });

  it('does not flag neighbouring code points or ordinary non-ASCII text', () => {
    const near = [0x2029, 0x202f, 0x2065, 0x206a, 0x200d, 0x2010, 0x061b, 0x061d].map(cp);
    expect(findBidiLines(Buffer.from(`${near.join('')} café 日本`, 'utf8'))).toEqual([]);
  });

  it('scans a .md or .ts file even if it contains a NUL byte', () => {
    const bytes = Buffer.concat([Buffer.from([0]), Buffer.from(cp(0x202e), 'utf8')]);
    expect(scanBytes('x', 'notes.md', bytes)).toEqual(['x:1']);
    expect(scanBytes('x', 'a.ts', bytes)).toEqual(['x:1']);
  });
});

describe('media skip requires a real signature', () => {
  const bidi = Buffer.from(`${cp(0x202e)}\n`, 'utf8');
  const real: Record<string, Buffer> = {
    'a.webp': Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]),
    'a.wav': Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE')]),
    'a.png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    'a.ico': Buffer.from([0, 0, 1, 0]),
    'a.jpg': Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    'a.jpeg': Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    'a.gif': Buffer.from('GIF89a'),
    'a.avif': Buffer.concat([Buffer.alloc(4), Buffer.from('ftypavif')]),
    'b.avif': Buffer.concat([Buffer.alloc(4), Buffer.from('ftypavis')]),
    'a.woff': Buffer.from('wOFF'),
    'a.woff2': Buffer.from('wOF2'),
    'a.ttf': Buffer.from([0, 1, 0, 0]),
    'b.ttf': Buffer.from('true'),
    'a.otf': Buffer.from('OTTO'),
    'a.mp3': Buffer.from('ID3\x04'),
    'b.mp3': Buffer.from([0xff, 0xfb, 0x90]),
    'a.ogg': Buffer.from('OggS'),
    'a.m4a': Buffer.concat([Buffer.alloc(4), Buffer.from('ftypM4A ')]),
    'a.mp4': Buffer.concat([Buffer.alloc(4), Buffer.from('ftypisom')]),
    'a.webm': Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
  };

  it.each(Object.entries(real))(
    'skips %s with a genuine header, scans it with a fake one',
    (name, header) => {
      expect(scanBytes('f', name, Buffer.concat([header, Buffer.from([0x0a, 0]), bidi]))).toEqual(
        [],
      );
      expect(scanBytes('f', name, Buffer.concat([Buffer.from('text '), bidi]))).toEqual(['f:1']);
    },
  );

  it('rejects short, near-miss and extensionless inputs', () => {
    expect(isRealMedia('a.png', Buffer.from([0x89, 0x50]))).toBe(false);
    expect(isRealMedia('a.mp3', Buffer.from([0xff]))).toBe(false);
    expect(isRealMedia('a.mp3', Buffer.from([0xff, 0x10]))).toBe(false);
    expect(isRealMedia('a.webp', Buffer.from('RIFF....WEBX'))).toBe(false);
    expect(isRealMedia('README', Buffer.from('RIFF....WEBP'))).toBe(false);
    expect(
      isRealMedia('a.PNG', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])),
    ).toBe(true);
  });

  it('requires a NUL byte in the first 8000 bytes as well as the signature', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const text = Buffer.from(` ${cp(0x202e)}\n`, 'utf8');
    const flagged = (name: string, head: Buffer) =>
      scanBytes('f', name, Buffer.concat([head, text]));
    expect(flagged('a.png', png)).toEqual(['f:3']); // the signature itself holds two LFs
    expect(flagged('a.ttf', Buffer.from('true'))).toEqual(['f:1']);
    expect(flagged('a.mp3', Buffer.from([0xff, 0xf0]))).toEqual(['f:1']);
    const late = Buffer.concat([png, Buffer.alloc(8000, 0x61), Buffer.from([0]), text]);
    expect(isRealMedia('a.png', late)).toBe(false);
    expect(isRealMedia('a.png', Buffer.concat([png, Buffer.from([0])]))).toBe(true);
  });

  it('flags a text file named .png in the index and on disk', () => {
    withTempRepo({ 'fake.png': Buffer.from(`not an image ${cp(0x202e)}\n`, 'utf8') }, (root) => {
      expect(scanIndex(root)).toEqual(['fake.png (index):1']);
      expect(scanDisk(root)).toEqual(['fake.png (working tree):1']);
    });
  });
});

describe('UTF-16 byte order mark', () => {
  it('fails text files that start with a BOM, in either order', () => {
    expect(scanBytes('u', 'a.md', Buffer.from([0xff, 0xfe, 0x61, 0x00]))).toEqual([
      'u: UTF-16 byte order mark',
    ]);
    expect(scanBytes('u', 'a.md', Buffer.from([0xfe, 0xff, 0x00, 0x61]))).toEqual([
      'u: UTF-16 byte order mark',
    ]);
  });

  it('allows a UTF-8 BOM and does not apply to real media', () => {
    expect(scanBytes('u', 'a.md', Buffer.from([0xef, 0xbb, 0xbf, 0x61]))).toEqual([]);
    expect(scanBytes('u', 'a.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xfe, 0]))).toEqual([]);
  });
});

describe('index scan cannot be dodged locally', () => {
  const dirty = Buffer.from(`const s = "${cp(0x202e)}";\nok\n`, 'utf8');

  it('scans a staged file that was then deleted from disk', () => {
    withTempRepo({ 'src/a.ts': dirty }, (root) => {
      rmSync(join(root, 'src/a.ts'));
      expect(scanIndex(root)).toEqual(['src/a.ts (index):1']);
      expect(scanDisk(root)).toEqual([]);
    });
  });

  it('scans the staged blob when the disk copy was cleaned and skip-worktree is set', () => {
    withTempRepo({ 'a.ts': dirty }, (root) => {
      git(root, ['update-index', '--skip-worktree', 'a.ts']);
      writeFileSync(join(root, 'a.ts'), 'clean\n');
      expect(scanDisk(root)).toEqual([]);
      expect(scanIndex(root)).toEqual(['a.ts (index):1']);
    });
  });

  it('reports a bidi character present only in the working-tree copy', () => {
    withTempRepo({ 'a.ts': Buffer.from('clean\n') }, (root) => {
      writeFileSync(join(root, 'a.ts'), dirty);
      expect(scanIndex(root)).toEqual([]);
      expect(scanDisk(root)).toEqual(['a.ts (working tree):1']);
    });
  });

  it('scans HEAD blobs after git rm --cached or a staged clean revert', () => {
    const commit = (root: string) =>
      git(root, [
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@t',
        '-c',
        'commit.gpgsign=false',
        'commit',
        '-q',
        '-m',
        'x',
      ]);
    withTempRepo({ 'a.ts': dirty, 'b.ts': dirty }, (root) => {
      commit(root);
      git(root, ['rm', '--cached', '-q', 'a.ts']);
      writeFileSync(join(root, 'b.ts'), 'clean\n');
      git(root, ['add', 'b.ts']);
      expect(scanIndex(root).sort()).toEqual(['a.ts (HEAD):1', 'b.ts (HEAD):1']);
    });
  });

  it('ignores inherited GIT_* variables: a decoy repo index is untouched', () => {
    // GIT_DIR and GIT_INDEX_FILE point at a second throwaway repo, never the real one, so a regressed
    // filter cannot damage the real index.
    withTempRepo({ 'decoy.txt': Buffer.from('decoy\n') }, (decoy) => {
      const decoyDir = join(decoy, '.git');
      const decoyIndex = join(decoyDir, 'index');
      const digest = () => createHash('sha256').update(readFileSync(decoyIndex)).digest('hex');
      const before = digest();
      const saved = { dir: process.env.GIT_DIR, index: process.env.GIT_INDEX_FILE };
      process.env.GIT_DIR = decoyDir;
      process.env.GIT_INDEX_FILE = decoyIndex;
      try {
        withTempRepo({ 'a.ts': dirty }, (root) => {
          expect(scanIndex(root)).toEqual(['a.ts (index):1']);
          expect(gitEnv().GIT_DIR).toBeUndefined();
          expect(gitEnv().GIT_INDEX_FILE).toBeUndefined();
          expect(gitEnv().GIT_CONFIG_NOSYSTEM).toBe('1');
        });
      } finally {
        for (const [k, v] of [
          ['GIT_DIR', saved.dir],
          ['GIT_INDEX_FILE', saved.index],
        ] as const) {
          if (v === undefined) delete process.env[k];
          else process.env[k] = v;
        }
      }
      expect(digest()).toBe(before);
    });
  });

  it('reads identical blobs once and skips non-blob entries cleanly', () => {
    withTempRepo({ 'a.txt': Buffer.from('same\n'), 'b.txt': Buffer.from('same\n') }, (root) => {
      expect(scanIndex(root)).toEqual([]);
    });
  });

  it('throws if git cannot return a blob', () => {
    withTempRepo({ 'a.txt': Buffer.from('x\n') }, (root) => {
      expect(() => readBlobs(root, ['0'.repeat(40)])).toThrow(/not a readable blob/);
    });
  });
});

describe('tracked files', () => {
  it('staged/committed content has no bidirectional control characters or UTF-16 BOM', () => {
    expect(indexEntries(ROOT).length).toBeGreaterThan(0);
    expect(scanIndex(ROOT), 'use escapes such as \\u202E').toEqual([]);
  });

  it('working-tree content has no bidirectional control characters or UTF-16 BOM', () => {
    expect(scanDisk(ROOT), 'use escapes such as \\u202E').toEqual([]);
  });

  it('scans the text fixtures that carry media names', () => {
    const fixtures = indexEntries(ROOT).filter((e) =>
      e.path.startsWith('tests/assets/fixtures/good/'),
    );
    expect(fixtures.length).toBeGreaterThan(0);
    for (const e of fixtures) {
      const bytes = readFileSync(resolve(ROOT, e.path));
      expect(isRealMedia(e.path, bytes), e.path).toBe(false);
    }
  });
});
