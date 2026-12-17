/// <reference types="node" />
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tabIconFile, type TabIcon } from '../../src/alerts/tabIndicator';

const REPO = resolve(import.meta.dirname, '../..');
const read = (rel: string): string => readFileSync(join(REPO, rel), 'utf8');
const tokens = read('src/theme/tokens.css');

function block(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no ${selector}`);
  return css.slice(start, css.indexOf('}', start));
}
function token(css: string, selector: string, name: string): string {
  const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block(css, selector));
  if (m === null) throw new Error(`no ${name}`);
  return m[1]!.toLowerCase();
}
const light = (name: string): string => token(tokens, ':root', name);
const dark = (name: string): string => token(tokens, ":root[data-theme='dark']", name);

const PAIRS = {
  progress: { bg: 'color-accent', fg: 'color-on-accent' },
  alert: { bg: 'color-danger', fg: 'color-on-danger' },
} as const;

/** Returns the problems found in one icon's colours, [] when they match the tokens. */
function colourProblems(svg: string, kind: keyof typeof PAIRS): string[] {
  const { bg, fg } = PAIRS[kind];
  const style = /<style>([\s\S]*?)<\/style>/.exec(svg)?.[1] ?? '';
  const mediaAt = style.indexOf('@media (prefers-color-scheme: dark)');
  const base = style.slice(0, mediaAt);
  const media = style.slice(mediaAt);
  const hexes = (s: string): string[] => (s.match(/#[0-9a-fA-F]{6}/g) ?? []).map((h) => h.toLowerCase());
  const problems: string[] = [];
  if (mediaAt < 0) return ['no dark media query'];
  if (hexes(base).sort().join() !== [light(bg), light(fg)].sort().join()) problems.push('light mismatch');
  if (hexes(media).sort().join() !== [dark(bg), dark(fg)].sort().join()) problems.push('dark mismatch');
  const allowed = new Set([light(bg), light(fg), dark(bg), dark(fg)]);
  for (const h of hexes(svg)) if (!allowed.has(h)) problems.push(`stray ${h}`);
  return problems;
}

/** Returns the forbidden constructs in a string. */
function forbidden(svg: string): string[] {
  const checks: [string, RegExp][] = [
    ['script', /<script/i],
    ['event attribute', /\son\w+\s*=/i],
    ['href', /href/i],
    ['url(', /url\(/i],
    ['@import', /@import/i],
    ['foreignObject', /<foreignObject/i],
  ];
  return checks.filter(([, re]) => re.test(svg)).map(([name]) => name);
}

const files: { name: string; kind: keyof typeof PAIRS; n?: number }[] = [
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
    name: `favicon-progress-${n}.svg`,
    kind: 'progress' as const,
    n,
  })),
  { name: 'favicon-alert.svg', kind: 'alert' },
];
const svgOf = (name: string): string => read(`public/icons/${name}`);

describe('tab icons', () => {
  it('(1) colours equal the theme tokens', () => {
    for (const f of files) expect(colourProblems(svgOf(f.name), f.kind), f.name).toEqual([]);
  });

  it('(1) positive control: a changed hex fails the same helper', () => {
    const changed = svgOf('favicon-progress-3.svg').replace('#47683a', '#47683b');
    expect(colourProblems(changed, 'progress').length).toBeGreaterThan(0);
    expect(colourProblems('<svg><style>.a{fill:#47683a}</style></svg>', 'progress')).toEqual(['no dark media query']);
  });

  it('(2) progress N has pathLength 8 and dasharray "N 8"', () => {
    for (const f of files.filter((x) => x.kind === 'progress')) {
      const svg = svgOf(f.name);
      expect(svg, f.name).toContain('pathLength="8"');
      expect(svg, f.name).toContain(`stroke-dasharray="${f.n} 8"`);
    }
  });

  it('(3) no script, event attribute, href, url(, @import or foreignObject', () => {
    for (const f of files) expect(forbidden(svgOf(f.name)), f.name).toEqual([]);
  });

  it('(3) positive control: the helper rejects each seeded construct', () => {
    expect(forbidden('<script>')).toEqual(['script']);
    expect(forbidden('<rect onload="x()"/>')).toEqual(['event attribute']);
    expect(forbidden('<use href="#a"/>')).toEqual(['href']);
    expect(forbidden('fill:url(#a)')).toEqual(['url(']);
    expect(forbidden('@import "a";')).toEqual(['@import']);
    expect(forbidden('<foreignObject/>')).toEqual(['foreignObject']);
  });

  it('(4) each file is at most 1024 bytes', () => {
    for (const f of files) expect(Buffer.byteLength(svgOf(f.name)), f.name).toBeLessThanOrEqual(1024);
  });

  it('every tabIconFile exists in public/icons and has a favicon manifest entry', () => {
    const manifest = JSON.parse(read('src/assets/manifest.json')) as {
      icons: { file: string; purpose: string }[];
    };
    const icons: TabIcon[] = ['idle', 'alert', 1, 2, 3, 4, 5, 6, 7, 8];
    for (const icon of icons) {
      const file = `public/icons/${tabIconFile(icon)}`;
      expect(existsSync(join(REPO, file)), file).toBe(true);
      expect(manifest.icons.find((e) => e.file === file)?.purpose, file).toBe('favicon');
    }
  });
});
