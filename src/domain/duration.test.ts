import { describe, expect, it } from 'vitest';
import {
  formatClock,
  formatDuration,
  normaliseLabel,
  parseDuration,
  type ParseError,
} from './duration';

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
  ])('returns quickly on 10 000 characters of %s', (_name, input) => {
    const start = performance.now();
    expect(parseDuration(input)).toEqual(bad('input-too-long'));
    expect(performance.now() - start).toBeLessThan(50);
  });

  it('is fast on the longest accepted pathological input', () => {
    const start = performance.now();
    parseDuration('1 '.repeat(40));
    parseDuration('1m'.repeat(40));
    expect(performance.now() - start).toBeLessThan(50);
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
  ])('%i -> %s', (seconds, text) => {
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
  ])('%i ms -> %s', (ms, text) => {
    expect(formatClock(ms)).toBe(text);
  });
});
