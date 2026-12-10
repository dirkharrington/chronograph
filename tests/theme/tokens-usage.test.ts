/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const SRC = resolve(import.meta.dirname, '../../src');
const TOKENS = join(SRC, 'theme/tokens.css');

/** Literals that must live in tokens.css only (design section 7). */
const FORBIDDEN: readonly (readonly [label: string, pattern: RegExp])[] = [
  ['hex colour', /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![0-9a-z_-])/i],
  ['rgb()', /\brgba?\(/i],
  ['hsl()', /\bhsla?\(/i],
  ['oklch()', /\boklch\(/i],
  ['length literal', /(?<![\w.-])\d*\.?\d+(?:px|rem|em)\b/i],
];

function findLiterals(source: string): string[] {
  return FORBIDDEN.filter(([, pattern]) => pattern.test(source)).map(([label]) => label);
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)],
  );
}

const files = walk(SRC).filter(
  (f) => /\.(css|tsx)$/.test(f) && !/\.test\.tsx$/.test(f) && f !== TOKENS,
);

describe('token usage', () => {
  it('scans at least the app CSS', () => {
    expect(files.map((f) => relative(SRC, f))).toContain('theme/global.css');
  });

  it.each(files.map((f) => [relative(SRC, f), f] as const))(
    '%s has no colour or length literals',
    (_name, file) => {
      expect(findLiterals(readFileSync(file, 'utf8'))).toEqual([]);
    },
  );

  it('tokens.css itself does define the literals', () => {
    expect(findLiterals(readFileSync(TOKENS, 'utf8')).length).toBeGreaterThan(0);
  });
});

describe('literal scanner', () => {
  it.each([
    ['color: #fff;', 'hex colour'],
    ['color: #1B1F17;', 'hex colour'],
    ['color: #11223344;', 'hex colour'],
    ['background: rgb(0 0 0 / 0.5);', 'rgb()'],
    ['background: rgba(0, 0, 0, 0.5);', 'rgb()'],
    ['color: hsl(120 30% 40%);', 'hsl()'],
    ['color: oklch(60% 0.1 140);', 'oklch()'],
    ['padding: 12px;', 'length literal'],
    ['margin: 0.5rem;', 'length literal'],
    ['gap: 1em;', 'length literal'],
    ['style={{ width: "44px" }}', 'length literal'],
  ])('flags %s', (source, label) => {
    expect(findLiterals(source)).toContain(label);
  });

  it.each([
    ['color: var(--color-text);'],
    ['padding: var(--space-3);'],
    ['<a href="#main">Skip</a>'],
    ['transition: opacity var(--duration-fast);'],
    ['width: 100%; z-index: 2; line-height: 1.5;'],
    ['const x = "remember the item";'],
  ])('allows %s', (source) => {
    expect(findLiterals(source)).toEqual([]);
  });
});
