import { describe, expect, it } from 'vitest';
import {
  checkLabel,
  formatClock,
  formatDuration,
  MAX_INPUT_CODE_UNITS,
  normaliseLabel,
  parseDuration,
  toDisplayLabel,
  type ParseError,
} from './duration';

/**
 * Timing without wall-clock limits: an absolute millisecond bound fails on a loaded machine. Instead time
 * an input of size n and one of size 8n (best of several runs each, so scheduler pauses drop out) and
 * require the ratio to stay far below quadratic (64x). Linear is about 8x; the limit leaves room for noise.
 * An absolute ceiling remains only as a hang guard.
 */
const SCALE = 8;
const MAX_RATIO = 30;
/**
 * For inputs the 80 character cap already bounds: the token-window search is polynomial by design (measured
 * ratios for 8x reach about 45), so the limit only has to separate that from exponential regex backtracking,
 * which would be in the thousands or more at 80 characters.
 */
const MAX_RATIO_BOUNDED = 200;
const HANG_GUARD_MS = 5_000;

function best(fn: () => void, reps: number, runs = 7): number {
  let min = Infinity;
  for (let r = 0; r < runs; r += 1) {
    const start = performance.now();
    for (let i = 0; i < reps; i += 1) fn();
    min = Math.min(min, performance.now() - start);
  }
  return min;
}

/** `run` is built per size so input construction stays outside the timing. */
function expectScalesBelowQuadratic(
  make: (size: number) => () => void,
  size: number,
  reps = 1,
  maxRatio = MAX_RATIO,
) {
  const small = make(size);
  const large = make(size * SCALE);
  small(); // warm up the JIT
  large();
  const tSmall = Math.max(best(small, reps), 0.01); // floor avoids dividing by a timer-resolution zero
  const tLarge = best(large, reps);
  expect(tLarge).toBeLessThan(HANG_GUARD_MS);
  expect(tLarge / tSmall).toBeLessThan(maxRatio);
}

const ok = (seconds: number, label: string | null = null) => ({ ok: true, seconds, label });
const bad = (error: ParseError) => ({ ok: false, error });

describe('parseDuration: success rows', () => {
  it.each<[string, number, string | null]>([
    ['5m', 300, null],
    ['5 min', 300, null],
    ['5', 300, null],
    ['90s', 90, null],
    ['90 sec', 90, null],
    ['1:30', 90, null],
    ['01:30', 90, null],
    ['90:00', 5400, null],
    ['1:05:00', 3900, null],
    ['1h', 3600, null],
    ['1 hour', 3600, null],
    ['1h30', 5400, null],
    ['1h 30', 5400, null],
    ['1h30m', 5400, null],
    ['1.5h', 5400, null],
    ['1h15m', 4500, null],
    ['1h 15m', 4500, null],
    ['1 hour 15 minutes', 4500, null],
    ['4m30s', 270, null],
    ['4m30', 270, null],
    ['4m 30', 270, null],
    ['2.5', 150, null],
    ['0.6s', 1, null],
    ['24h', 86_400, null],
    ['24:00:00', 86_400, null],
    ['tea 4m', 240, 'tea'],
    ['  Tea   4M ', 240, 'Tea'],
    ['focus 25', 1500, 'focus'],
    ['4m tea', 240, 'tea'],
    ['2 eggs', 120, 'eggs'],
    ['level 2 boss 5m', 300, 'level 2 boss'],
    ['tea 5 min', 300, 'tea'],
  ])('%j -> %i s, label %j', (input, seconds, label) => {
    expect(parseDuration(input)).toEqual(ok(seconds, label));
  });

  it('accepts the unit aliases', () => {
    expect(parseDuration('1 hr 2 mins 3 secs')).toEqual(ok(3723));
    expect(parseDuration('1 hrs 2 minute 3 second')).toEqual(ok(3723));
    expect(parseDuration('1 HOURS')).toEqual(ok(3600));
  });
});

describe('parseDuration: error rows', () => {
  it.each(['', '   '])('%j is empty', (input) => {
    expect(parseDuration(input)).toEqual(bad('empty'));
  });

  it.each([
    'tea',
    '1:5',
    '1:60',
    '1:05:60',
    '5m 1h',
    '1h 2h',
    '30s 10',
    '-5m',
    '5x',
    '2 5',
    '1.5.5m',
  ])('%j is no-duration', (input) => {
    expect(parseDuration(input)).toEqual(bad('no-duration'));
  });

  it.each(['0', '0:00', '0.2s'])('%j is zero', (input) => {
    expect(parseDuration(input)).toEqual(bad('zero'));
  });

  it.each(['25h', '24:00:01', '1441'])('%j is too-long', (input) => {
    expect(parseDuration(input)).toEqual(bad('too-long'));
  });

  it('rejects a 41-character label', () => {
    expect(parseDuration(`${'a'.repeat(41)} 5m`)).toEqual(bad('label-too-long'));
    expect(parseDuration(`${'a'.repeat(40)} 5m`)).toEqual(ok(300, 'a'.repeat(40)));
  });

  it('counts code points, not UTF-16 units', () => {
    expect(parseDuration(`${'😀'.repeat(40)} 5m`)).toEqual(ok(300, '😀'.repeat(40)));
    expect(parseDuration(`${'😀'.repeat(41)} 5m`)).toEqual(bad('label-too-long'));
  });

  it('rejects 81 characters, accepts 80', () => {
    expect(parseDuration('a'.repeat(81))).toEqual(bad('input-too-long'));
    expect(parseDuration('5m'.padEnd(80, ' '))).toEqual(ok(300));
  });
});

describe('parseDuration: ReDoS guard', () => {
  it.each([
    ['digits', '1'.repeat(10_000)],
    ['spaces then junk', `${' '.repeat(10_000)}x`],
    ['repeated units', '1m'.repeat(5_000)],
    ['dots', '1.'.repeat(5_000)],
  ])('rejects 10 000 characters of %s without superlinear cost', (_name, input) => {
    expect(parseDuration(input)).toEqual(bad('input-too-long'));
    const unit = input.slice(0, 2);
    expectScalesBelowQuadratic(
      (n) => {
        const text = unit.repeat(n);
        return () => void parseDuration(text);
      },
      1_250,
      200,
    );
  });

  it('does not blow up on the longest accepted pathological input', () => {
    for (const unit of ['1 ', '1m']) {
      expectScalesBelowQuadratic(
        (n) => {
          const text = unit.repeat(n);
          return () => void parseDuration(text);
        },
        5,
        200,
        MAX_RATIO_BOUNDED,
      );
    }
  });
});

describe('parseDuration: emoji, format characters and length boundaries', () => {
  const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}';
  const scotland = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}';
  it('keeps emoji labels', () => {
    expect(parseDuration('\u{1F375} tea 4m')).toEqual(ok(240, '\u{1F375} tea'));
    expect(parseDuration(`${family} 5m`)).toEqual(ok(300, family));
    expect(parseDuration(`${scotland} 5m`)).toEqual(ok(300, scotland));
    expect(parseDuration('\u{1F44D}\u{1F3FD} 5m')).toEqual(ok(300, '\u{1F44D}\u{1F3FD}'));
    expect(parseDuration('1\uFE0F\u20E3 5m')).toEqual(ok(300, '1\uFE0F\u20E3'));
  });
  it.each([
    ['te\u202Ea 5m', 'tea'],
    ['te\u2066a\u2069 5m', 'tea'],
    ['t\u200Bea 5m', 'tea'],
    ['a\u200D 5m', 'a'],
    ['a\u200D\u200Db 5m', 'ab'],
    ['a\u{E0041} 5m', 'a'],
  ])('%j -> label %j', (input, label) => {
    expect(parseDuration(input)).toEqual(ok(300, label));
  });
  it.each(['\u200B 5m', '\u200D 5m', '\u202E 5m'])('%j gives a null label', (input) => {
    expect(parseDuration(input)).toEqual(ok(300, null));
  });
  it('counts a ZWJ sequence by code points in the 40-point label limit', () => {
    const label = `${family}${'a'.repeat(33)}`; // 7 + 33 = 40 code points
    expect(parseDuration(`${label} 5m`)).toEqual(ok(300, label));
    expect(parseDuration(`${label}a 5m`)).toEqual(bad('label-too-long'));
  });
  it('treats 80 code points as acceptable and 81 as too long', () => {
    expect(parseDuration(`${'a'.repeat(77)} 5m`)).toEqual(bad('label-too-long'));
    expect(parseDuration(`${' '.repeat(79)}5`)).toEqual(ok(300));
    expect(parseDuration('a'.repeat(81))).toEqual(bad('input-too-long'));
  });
  it('applies the 160 code unit pre-check', () => {
    expect(MAX_INPUT_CODE_UNITS).toBe(160);
    expect(parseDuration('\u{1F600}'.repeat(80))).toEqual(bad('no-duration'));
    expect(parseDuration('\u{1F600}'.repeat(81))).toEqual(bad('input-too-long'));
    expect(parseDuration(`${'\u{1F600}'.repeat(80)}a`)).toEqual(bad('input-too-long'));
    expect(parseDuration(' '.repeat(161))).toEqual(bad('input-too-long'));
  });
  it.each([['5 '.repeat(40)], ['1.'.repeat(40)], ['1a'.repeat(40)], ['\u{1F600}'.repeat(80)]])(
    'does not blow up on worst-case 80 code point input %#',
    (input) => {
      const unit = Array.from(input).slice(0, 2).join('');
      const units = Array.from(input).length / Array.from(unit).length;
      expectScalesBelowQuadratic(
        (n) => {
          const text = unit.repeat(n);
          return () => void parseDuration(text);
        },
        units / SCALE,
        200,
        MAX_RATIO_BOUNDED,
      );
    },
  );
});

describe('normaliseLabel: format characters', () => {
  it('runs in linear time on a 100 000 character mix', () => {
    expect(normaliseLabel('\u200D \u{E0020}'.repeat(25_000))).toBeNull();
    expectScalesBelowQuadratic((n) => {
      const mix = '\u200D \u{E0020}'.repeat(n);
      return () => void normaliseLabel(mix);
    }, 12_500);
  });
  it('removes bidi, zero-width and soft hyphen characters', () => {
    expect(normaliseLabel('a\u200E\u200F\u061C\u2060\u00AD\u200C\u202Ab')).toBe('ab');
  });
  it('removes a malformed tag sequence tail but keeps the flag base', () => {
    expect(normaliseLabel('\u{1F3F4}\u{E0067}\u{E0062}')).toBe('\u{1F3F4}');
    expect(normaliseLabel('\u{1F3F4}\u{E0020}\u{E007F}')).toBe('\u{1F3F4}');
  });
  it('drops a joiner next to a space, at the edges or doubled, and collapses the gap', () => {
    expect(normaliseLabel('a \u200D b')).toBe('a b');
    expect(normaliseLabel('\u200Da')).toBe('a');
    expect(normaliseLabel('a\u200D \u200Db')).toBe('a b');
  });
  it('is idempotent', () => {
    const samples = [
      'a\u200D\u200Db',
      ' \u200D x \u200D ',
      `\u{1F468}\u200D\u{1F469}\u200D\u{1F467}`,
      '\u{1F3F4}\u{E0067}\u{E007F}',
      'x\u200B\u200D\u200By',
      'a\u200D\u2060\u200Db',
    ];
    for (const sample of samples) {
      const once = normaliseLabel(sample);
      expect(normaliseLabel(once ?? '')).toBe(once);
    }
  });
});

describe('toDisplayLabel', () => {
  it('passes null and empty results through as null', () => {
    expect(toDisplayLabel(null)).toBeNull();
    expect(toDisplayLabel('\u202E \u200B')).toBeNull();
  });
  it('strips format characters', () => {
    expect(toDisplayLabel('te\u202Ea')).toBe('tea');
  });
  it('keeps a label of at most 40 code points', () => {
    expect(toDisplayLabel('a'.repeat(40))).toBe('a'.repeat(40));
  });
  it('caps a long label at 39 code points plus an ellipsis', () => {
    const out = toDisplayLabel('a'.repeat(200));
    expect(out).toBe(`${'a'.repeat(39)}\u2026`);
    expect(Array.from(out ?? '')).toHaveLength(40);
  });
  it('drops a surrogate pair split by the 160 unit bound', () => {
    const out = toDisplayLabel(`${'a'.repeat(159)}\u{1F600}`);
    expect(out).toBe(`${'a'.repeat(39)}\u2026`);
    expect(toDisplayLabel(`${'\u{1F600}'.repeat(100)}`)).toBe(`${'\u{1F600}'.repeat(39)}\u2026`);
  });
  it('removes stray tag characters a cut leaves behind', () => {
    const flag = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}';
    expect(toDisplayLabel(`${'a'.repeat(35)}${flag}`)).toBe(`${'a'.repeat(35)}\u{1F3F4}\u2026`);
  });
  it('handles a hostile huge string quickly', () => {
    expect(toDisplayLabel('\u202E'.repeat(1_000_000) + 'x'.repeat(1_000_000))).toBeNull();
    expectScalesBelowQuadratic(
      (n) => {
        const text = '\u202E'.repeat(n) + 'x'.repeat(n);
        return () => void toDisplayLabel(text);
      },
      125_000,
      20,
    );
  });
});

describe('normaliseLabel', () => {
  it('trims and collapses whitespace', () => {
    expect(normaliseLabel('  a \t\n b  ')).toBe('a b');
  });
  it('drops control characters', () => {
    expect(normaliseLabel('a\u0000b\u001f c\u007f')).toBe('ab c');
    expect(normaliseLabel('a \u0001 b')).toBe('a b');
  });
  it('returns null for an empty result', () => {
    expect(normaliseLabel('')).toBeNull();
    expect(normaliseLabel(' \u0000 \t ')).toBeNull();
  });
});

describe('formatDuration', () => {
  it.each([
    [240, '4 min'],
    [90, '1 min 30 s'],
    [5400, '1 h 30 min'],
    [45, '45 s'],
    [3600, '1 h'],
    [3601, '1 h 1 s'],
    [86_400, '24 h'],
    [0, '0 s'],
    [90.9, '1 min 30 s'],
    [Number.NaN, '0 s'],
    [Number.POSITIVE_INFINITY, '0 s'],
    [Number.NEGATIVE_INFINITY, '0 s'],
    [-5, '0 s'],
  ])('%f -> %s', (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
  });
});

describe('formatClock', () => {
  it.each([
    [239_001, '4:00'],
    [59_000, '0:59'],
    [5_400_000, '1:30:00'],
    [0, '0:00'],
    [1, '0:01'],
    [-500, '0:00'],
    [3_599_000, '59:59'],
    [3_600_000, '1:00:00'],
    [3_661_000, '1:01:01'],
    [Number.NaN, '0:00'],
    [Number.POSITIVE_INFINITY, '0:00'],
    [Number.NEGATIVE_INFINITY, '0:00'],
  ])('%f ms -> %s', (ms, text) => {
    expect(formatClock(ms)).toBe(text);
  });
});

describe('checkLabel', () => {
  const FAMILY = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}';
  const SCOT = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}';
  const ok = (label: string | null) => ({ ok: true, label });

  it.each([
    ['tea', 'tea'],
    ['  Tea   time ', 'Tea time'],
    ['', null],
    ['   ', null],
    ['\u200B', null],
    ['te\u202Ea', 'tea'],
    [FAMILY, FAMILY],
    [SCOT, SCOT],
    ['5m', '5m'],
    ['tea 4m', 'tea 4m'],
  ])('%j gives %j', (raw, label) => {
    expect(checkLabel(raw)).toEqual(ok(label));
  });

  it('allows 40 code points with a ZWJ emoji and refuses 41', () => {
    const name = FAMILY + 'a'.repeat(33);
    expect(Array.from(name)).toHaveLength(40);
    expect(checkLabel(name)).toEqual(ok(name));
    expect(checkLabel(name + 'a')).toEqual({ ok: false, error: 'label-too-long' });
  });

  it('separates the input limits from the label limit', () => {
    expect(checkLabel('a'.repeat(81))).toEqual({ ok: false, error: 'input-too-long' });
    expect(checkLabel('a'.repeat(161))).toEqual({ ok: false, error: 'input-too-long' });
    expect(checkLabel('\u{1F600}'.repeat(80))).toEqual({ ok: false, error: 'label-too-long' });
    expect(checkLabel('\u{1F600}'.repeat(81))).toEqual({ ok: false, error: 'input-too-long' });
  });

  it('agrees with parseDuration on the same name', () => {
    const names = [
      'tea',
      'Tea time',
      'te\u202Ea',
      FAMILY,
      SCOT,
      '\u{1F600}',
      'a  b   c',
      'x\u200D y',
      'a\u200D\u200Db',
      'a'.repeat(40),
      'a'.repeat(41),
      FAMILY + 'a'.repeat(36),
      FAMILY + 'a'.repeat(37),
      'b'.repeat(77),
      '\u{1F600}'.repeat(40),
      '\u{1F600}'.repeat(41),
      'cafe\u0301',
      'Tea\u200Bpot',
      '  padded  ',
      'z',
    ];
    let okCount = 0;
    let longCount = 0;
    for (const name of names) {
      const check = checkLabel(name);
      const parsed = parseDuration(`${name} 5m`);
      if (check.ok) {
        okCount += 1;
        expect(parsed).toEqual({ ok: true, seconds: 300, label: check.label });
      } else {
        longCount += 1;
        expect(parsed).toEqual({ ok: false, error: check.error });
      }
    }
    expect(okCount).toBeGreaterThan(0);
    expect(longCount).toBeGreaterThan(0);
  });

  it('only returns labels that are already normalised and bounded', () => {
    for (const raw of ['  Tea  ', FAMILY, 'te\u202Ea', 'a\u200D b', SCOT + ' x']) {
      const result = checkLabel(raw);
      if (!result.ok || result.label === null) throw new Error('expected a label');
      expect(normaliseLabel(result.label)).toBe(result.label);
      expect(Array.from(result.label).length).toBeLessThanOrEqual(40);
      expect(checkLabel(result.label)).toEqual(ok(result.label));
    }
  });

  it('returns quickly on hostile input', () => {
    for (const raw of ['x'.repeat(10_000), '\u200D \u{E0020}'.repeat(26).slice(0, 80)]) {
      const start = performance.now();
      checkLabel(raw);
      expect(performance.now() - start).toBeLessThan(50);
    }
  });
});
