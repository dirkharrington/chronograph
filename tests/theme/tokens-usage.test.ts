/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { MEDIA } from '../../src/theme/breakpoints';

const SRC = resolve(import.meta.dirname, '../../src');
const TOKENS = join(SRC, 'theme/tokens.css');

const BREAKPOINTS_FILE = 'theme/breakpoints.ts';
/** Files that may call matchMedia (design 7.1 rule 6). */
const MATCH_MEDIA_ALLOWED = new Set([BREAKPOINTS_FILE, 'theme/useTheme.ts', 'main.tsx']);

// The hex alternatives run longest first, and the lookahead rejects a hex-looking prefix of a longer word, so an
// anchor such as an in-page link id is not read as a colour.
const COLOUR_RULES: readonly (readonly [label: string, pattern: RegExp])[] = [
  ['hex colour', /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![0-9a-z_-])/i],
  ['rgb()', /\brgba?\(/i],
  ['hsl()', /\bhsla?\(/i],
  ['oklch()', /\boklch\(/i],
];
// Needs a number before the unit. The lookbehind stops a match starting inside a word, a number or a dashed name. The
// optional minus sits after it, so -4px is caught while the dash in space-4px or --4px still counts as part of a name.
const LENGTH_RULE: readonly [string, RegExp] = [
  'length literal',
  /(?<![\w.-])-?\d*\.?\d+(?:px|rem|em)\b/i,
];

// Any size-based media feature, including the range syntax in `width < 640px`, because only the sanctioned strings
// from breakpoints.ts may appear in a size query (design 7.1).
const SIZE_FEATURE =
  /(?<![\w-])(?:(?:min|max)-)?(?:device-)?(?:width|height)(?![\w-])|(?<![\w-])(?:(?:min|max)-)?aspect-ratio(?![\w-])/i;
const MEDIA_RE = /@media([^{]*)\{/g;
const SANCTIONED = new Set<string>(Object.values(MEDIA));

// Catches a query or length assembled from parts, such as a number followed by a separate 'px' string (the F16
// workaround that design 7.1 replaced).
const TS_RULES: readonly (readonly [label: string, pattern: RegExp])[] = [
  ['unit string', /(['"`])\s*(?:px|rem|em)\s*\1/i],
  ['unit after interpolation', /\}\s*(?:px|rem|em)\b/],
  ['width media feature', /\b(?:min|max)-(?:device-)?(?:width|height|aspect-ratio)\b/i],
];

const collapse = (s: string): string => s.replace(/\s+/g, ' ').trim();

/**
 * Applies design 7.1 rules 1-6 to one file's text. `rel` is the path relative to src (decides the file kind and the
 * exemptions). Returns the labels of the rules that fail.
 */
function scan(source: string, rel: string): string[] {
  const isCss = rel.endsWith('.css');
  const isBreakpoints = rel === BREAKPOINTS_FILE;
  const labels = new Set<string>();
  let text = source;

  if (isCss) {
    for (const m of source.matchAll(MEDIA_RE)) {
      const prelude = collapse(m[1] as string);
      if (SANCTIONED.has(prelude)) continue;
      if (SIZE_FEATURE.test(prelude) || LENGTH_RULE[1].test(prelude))
        labels.add('unsanctioned media query');
    }
    // Blank out sanctioned preludes so the lengths inside them don't trip the length rule below.
    text = source.replace(MEDIA_RE, (whole, prelude: string) =>
      SANCTIONED.has(collapse(prelude)) ? '@media {' : whole,
    );
  } else {
    if (!MATCH_MEDIA_ALLOWED.has(rel) && /\bmatchMedia\b/.test(source))
      labels.add('matchMedia outside allowed files');
    if (!isBreakpoints)
      for (const [label, pattern] of TS_RULES) if (pattern.test(source)) labels.add(label);
  }

  for (const [label, pattern] of COLOUR_RULES) if (pattern.test(text)) labels.add(label);
  if (!isBreakpoints && LENGTH_RULE[1].test(text)) labels.add(LENGTH_RULE[0]);
  return [...labels];
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)],
  );
}

// tokens.css is excluded because it is where the literals are defined. Test files and src/test/ are not app code.
const files = walk(SRC).filter(
  (f) =>
    /\.(?:css|tsx?|jsx?)$/.test(f) &&
    !/\.test\.[^/]+$/.test(f) &&
    !f.endsWith('.d.ts') &&
    !relative(SRC, f).startsWith('test/') &&
    f !== TOKENS,
);
const rels = files.map((f) => relative(SRC, f).split('\\').join('/'));

describe('token usage', () => {
  it('scans the app CSS, breakpoints.ts and useTheme.ts', () => {
    expect(rels).toEqual(
      expect.arrayContaining(['theme/global.css', 'theme/breakpoints.ts', 'theme/useTheme.ts']),
    );
  });

  it.each(files.map((f, i) => [rels[i] as string, f] as const))(
    '%s passes every rule',
    (rel, file) => {
      expect(scan(readFileSync(file, 'utf8'), rel)).toEqual([]);
    },
  );

  // Proves the scanner isn't a no-op: tokens.css must contain literals, so it must be flagged.
  it('tokens.css itself does define the literals', () => {
    expect(scan(readFileSync(TOKENS, 'utf8'), 'theme/other.css').length).toBeGreaterThan(0);
  });
});

const COMPONENT = 'components/Thing/Thing.tsx';
const STYLE = 'components/Thing/Thing.module.css';

describe('scanner must flag', () => {
  it.each([
    ['color: #fff;', STYLE, 'hex colour'],
    ['color: #1B1F17;', STYLE, 'hex colour'],
    ['color: #11223344;', STYLE, 'hex colour'],
    ['background: rgb(0 0 0 / 0.5);', STYLE, 'rgb()'],
    ['background: rgba(0, 0, 0, 0.5);', STYLE, 'rgb()'],
    ['color: hsl(120 30% 40%);', STYLE, 'hsl()'],
    ['color: oklch(60% 0.1 140);', STYLE, 'oklch()'],
    ['padding: 12px;', STYLE, 'length literal'],
    ['margin: 0.5rem;', STYLE, 'length literal'],
    ['gap: 1em;', STYLE, 'length literal'],
    ['margin: -4px;', STYLE, 'length literal'],
    ['margin:-4px;', STYLE, 'length literal'],
    ['margin: 0 -0.5rem;', STYLE, 'length literal'],
    ['inset: -.5em;', STYLE, 'length literal'],
    ['width: calc(100% - -4px);', STYLE, 'length literal'],
    ['translate: var(--x, -4px);', STYLE, 'length literal'],
    ["style={{ marginTop: '-4px' }}", COMPONENT, 'length literal'],
    ['style={{ width: "44px" }}', COMPONENT, 'length literal'],
    ['const c = "#1b1f17";', 'lib/colour.ts', 'hex colour'],
    ['const c = "#1b1f17";', BREAKPOINTS_FILE, 'hex colour'],
    ["`(max-width: ${639.98}${'px'})`", COMPONENT, 'unit string'],
    ["`(max-width: ${639.98}${'px'})`", COMPONENT, 'width media feature'],
    ['`(max-width: ${bp}px)`', COMPONENT, 'unit after interpolation'],
    ['`(max-width: ${bp}px)`', COMPONENT, 'width media feature'],
    ["'639.98' + 'px'", COMPONENT, 'unit string'],
    ['const q = "em";', 'lib/q.js', 'unit string'],
    ['window.matchMedia(MEDIA.phone)', COMPONENT, 'matchMedia outside allowed files'],
    ['@media (max-width: 640px) { a { b: c } }', STYLE, 'unsanctioned media query'],
    ['@media (max-width: 40em) { a { b: c } }', STYLE, 'unsanctioned media query'],
    ['@media (width < 640px) { a { b: c } }', STYLE, 'unsanctioned media query'],
    ['@media screen and (max-width: 639.98px) { a { b: c } }', STYLE, 'unsanctioned media query'],
    ['@media (max-width: 639.98px), print { a { b: c } }', STYLE, 'unsanctioned media query'],
    ['@media (min-width: var(--x)) { a { b: c } }', STYLE, 'unsanctioned media query'],
    ['@media (min-aspect-ratio: 16/9) { a { b: c } }', STYLE, 'unsanctioned media query'],
    [
      '@media (min-resolution: 2x) and (min-height: 1px) { a { b: c } }',
      STYLE,
      'unsanctioned media query',
    ],
    [
      '@media (min-width: 640px) and (max-width: 700px) { a { b: c } }',
      STYLE,
      'unsanctioned media query',
    ],
    ['@container (min-width: 400px) { a { b: c } }', STYLE, 'length literal'],
  ])('%s in %s -> %s', (source, rel, label) => {
    expect(scan(source, rel)).toContain(label);
  });
});

describe('scanner must allow', () => {
  it.each(Object.entries(MEDIA))('@media %s', (_name, value) => {
    expect(scan(`@media ${value} { a { b: c } }`, STYLE)).toEqual([]);
    expect(scan(`@media   ${value.replace(': ', ':   ')}\n{ a { b: c } }`, STYLE)).toEqual([]);
  });

  it.each([
    ['@media (prefers-reduced-motion: reduce) { a { b: c } }', STYLE],
    ['@media (orientation: portrait) { a { b: c } }', STYLE],
    ['@media print { a { b: c } }', STYLE],
    ['color: var(--color-text);', STYLE],
    ['padding: var(--space-3);', STYLE],
    ['padding: var(--space-4px);', STYLE],
    ['padding: var(--4px);', STYLE],
    ['.space-4px { color: inherit; }', STYLE],
    ['.space--4px { color: inherit; }', STYLE],
    ['margin: calc(-1 * var(--space-3));', STYLE],
    ['<div className="space-4px" />', COMPONENT],
    ['transition: opacity var(--duration-fast);', STYLE],
    ['width: 100%; z-index: 2; line-height: 1.5;', STYLE],
    ['<a href="#main">Skip</a>', COMPONENT],
    ['const x = "remember the item";', COMPONENT],
    ["style={{ minWidth: 'var(--card-min)' }}", COMPONENT],
    ["import { useLayout } from '../../theme/breakpoints';", COMPONENT],
    ["const phone = useLayout() === 'phone';", COMPONENT],
    ['window.matchMedia("(prefers-color-scheme: dark)")', 'theme/useTheme.ts'],
    ['window.matchMedia("(prefers-color-scheme: dark)")', 'main.tsx'],
    ["export const MEDIA = { phone: '(max-width: 639.98px)' };", BREAKPOINTS_FILE],
  ])('%s', (source, rel) => {
    expect(scan(source, rel)).toEqual([]);
  });
});
