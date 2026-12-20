/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(import.meta.dirname, '../../src/theme/tokens.css'), 'utf8');

/** Returns the body of the first rule whose selector line equals `selector`, by brace matching. */
function ruleBody(source: string, selector: string): string {
  const start = source.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`Selector not found in tokens.css: ${selector}`);
  let depth = 0;
  const open = source.indexOf('{', start);
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}' && --depth === 0) return source.slice(open + 1, i);
  }
  throw new Error(`Unclosed rule: ${selector}`);
}

function declarations(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g))
    out[m[1] as string] = (m[2] as string).trim();
  return out;
}

const light = declarations(ruleBody(css, ':root'));
const dark = declarations(ruleBody(css, ":root[data-theme='dark']"));
const systemDark = declarations(ruleBody(css, ":root:not([data-theme='light'])"));

// WCAG 2.x relative luminance. 0.03928 is the cut-off published before May 2021 (now 0.04045); 8-bit colours give the
// same result with either.
function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (m === null) throw new Error(`Expected a 6-digit hex colour, got "${hex}"`);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt((m[1] as string).slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

// WCAG AA: 4.5:1 for text, 3:1 for the borders and focus ring that identify a control (1.4.11).
const TEXT = 4.5;
const NON_TEXT = 3;
// --color-divider is deliberately absent: it is decorative, so design section 7 sets no contrast requirement for it.
const pairs: readonly (readonly [fg: string, bg: string, min: number])[] = [
  ['--color-text', '--color-bg', TEXT],
  ['--color-text', '--color-surface', TEXT],
  ['--color-text-muted', '--color-bg', TEXT],
  ['--color-text-muted', '--color-surface', TEXT],
  ['--color-on-accent', '--color-accent', TEXT],
  ['--color-on-accent', '--color-accent-hover', TEXT],
  ['--color-on-danger', '--color-danger', TEXT],
  ['--color-danger', '--color-bg', TEXT],
  ['--color-danger', '--color-surface', TEXT],
  ['--color-accent', '--color-bg', NON_TEXT],
  ['--color-focus', '--color-bg', NON_TEXT],
  ['--color-focus', '--color-surface', NON_TEXT],
  ['--color-border', '--color-bg', NON_TEXT],
  ['--color-border', '--color-surface', NON_TEXT],
];

describe.each([
  ['light', light],
  ['dark', dark],
])('contrast in the %s theme', (_name, tokens) => {
  it.each(pairs)('%s on %s is at least %s:1', (fg, bg, min) => {
    expect(ratio(tokens[fg] as string, tokens[bg] as string)).toBeGreaterThanOrEqual(min);
  });
});

describe('theme parity', () => {
  it('uses the same dark values for the system preference and the explicit override', () => {
    const { 'color-scheme': _ignored, ...rest } = systemDark;
    void _ignored;
    for (const [name, value] of Object.entries(rest)) expect(dark[name]).toBe(value);
    expect(Object.keys(systemDark).sort()).toEqual(Object.keys(dark).sort());
  });

  it('the dark theme overrides every colour the light theme defines, except constants', () => {
    const colours = Object.keys(light).filter(
      (k) => k.startsWith('--color-') && !k.includes('surface-glass'),
    );
    const constant = new Set(['--color-text-on-photo']);
    for (const name of colours) {
      expect(name in dark).toBe(true);
      if (!constant.has(name)) expect(dark[name]).not.toBe(light[name]);
    }
  });

  it('uses the brand accent in both themes', () => {
    expect(light['--color-accent']?.toLowerCase()).toBe('#47683a');
    expect(dark['--color-accent']?.toLowerCase()).toBe('#9dc183');
  });
});

describe('boundary tokens', () => {
  it('have the design section 7 values', () => {
    expect(light['--color-border']?.toLowerCase()).toBe('#7a8270');
    expect(dark['--color-border']?.toLowerCase()).toBe('#6e7866');
    expect(light['--color-divider']?.toLowerCase()).toBe('#d5d9cf');
    expect(dark['--color-divider']?.toLowerCase()).toBe('#2e352b');
  });
});

// Guards the helper itself, so a broken formula can't make every pair above pass.
describe('ratio helper', () => {
  it('matches known values', () => {
    expect(ratio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(ratio('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
  });

  it('rejects non-hex input', () => {
    expect(() => luminance('rgb(0 0 0)')).toThrow(/6-digit hex/);
  });
});
