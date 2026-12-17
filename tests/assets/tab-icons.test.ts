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

const PAIRS = {
  progress: { bg: 'color-accent', fg: 'color-on-accent' },
  alert: { bg: 'color-danger', fg: 'color-on-danger' },
} as const;

/**
 * Returns the problems found in one icon's colours, [] when they match the tokens. The icons use one fixed light-theme
 * pair, like favicon.svg: CI's SVG allowlist (check-dist) has no <style>, so a static icon can't follow dark mode, and
 * a solid tile reads on light and dark browser chrome alike.
 */
function colourProblems(svg: string, kind: keyof typeof PAIRS): string[] {
  const { bg, fg } = PAIRS[kind];
  const hexes = [
    ...new Set((svg.match(/#[0-9a-fA-F]{6}/g) ?? []).map((h) => h.toLowerCase())),
  ].sort();
  const problems: string[] = [];
  if (/<style/i.test(svg)) problems.push('has <style>');
  if (hexes.join() !== [light(bg), light(fg)].sort().join())
    problems.push(`colours ${hexes.join()}`);
  return problems;
}

/** Where the progress arc for N eighths ends: clockwise from 12 o'clock on a radius-20 circle at (32, 32). */
function arcEnd(n: number): string {
  const t = (2 * Math.PI * n) / 8;
  const f = (v: number): string => v.toFixed(2).replace(/\.?0+$/, '');
  return `${f(32 + 20 * Math.sin(t))} ${f(32 - 20 * Math.cos(t))}`;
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
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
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
    expect(colourProblems('<svg><style>.a{fill:#47683a}</style>#ffffff</svg>', 'progress')).toEqual(
      ['has <style>'],
    );
  });

  it('(2) progress N draws N eighths of the ring', () => {
    for (const f of files.filter((x) => x.kind === 'progress' && x.n! > 0)) {
      const n = f.n!;
      const d = /<path d="([^"]+)"/.exec(svgOf(f.name))?.[1];
      const want =
        n === 8
          ? 'M32 12 A20 20 0 1 1 32 52 A20 20 0 1 1 32 12'
          : `M32 12 A20 20 0 ${n > 4 ? 1 : 0} 1 ${arcEnd(n)}`;
      expect(d, f.name).toBe(want);
    }
  });

  it("(2) progress 0 (count up, just started) has no arc, only the start dot at 12 o'clock", () => {
    const svg = svgOf('favicon-progress-0.svg');
    expect(svg).not.toContain('<path');
    expect(svg).toContain('<circle cx="32" cy="12" r="4"');
  });

  it('(2) positive control: arcEnd is on the circle at the quarter points', () => {
    expect([arcEnd(2), arcEnd(4), arcEnd(6)]).toEqual(['52 32', '32 52', '12 32']);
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
    for (const f of files)
      expect(Buffer.byteLength(svgOf(f.name)), f.name).toBeLessThanOrEqual(1024);
  });

  it('every tabIconFile exists in public/icons and has a favicon manifest entry', () => {
    const manifest = JSON.parse(read('src/assets/manifest.json')) as {
      icons: { file: string; purpose: string }[];
    };
    const icons: TabIcon[] = ['idle', 'alert', 0, 1, 2, 3, 4, 5, 6, 7, 8];
    for (const icon of icons) {
      const file = `public/icons/${tabIconFile(icon)}`;
      expect(existsSync(join(REPO, file)), file).toBe(true);
      expect(manifest.icons.find((e) => e.file === file)?.purpose, file).toBe('favicon');
    }
  });
});
