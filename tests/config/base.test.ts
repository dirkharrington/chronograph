import { describe, expect, it } from 'vitest';
import { DEFAULT_BASE, resolveBase } from '../../config/base';

describe('resolveBase', () => {
  it('defaults to /chronograph/ when unset or empty', () => {
    expect(DEFAULT_BASE).toBe('/chronograph/');
    expect(resolveBase({})).toBe('/chronograph/');
    expect(resolveBase({ CHRONOGRAPH_BASE: undefined })).toBe('/chronograph/');
    expect(resolveBase({ CHRONOGRAPH_BASE: '' })).toBe('/chronograph/');
  });

  it.each(['/', '/chronograph/', '/a/b-c_d.e/'])('accepts %s', (value) => {
    expect(resolveBase({ CHRONOGRAPH_BASE: value })).toBe(value);
  });

  it.each([
    'chronograph',
    '/chronograph',
    'chronograph/',
    '//',
    '/a//b/',
    '/./',
    '/../',
    '/.hidden/',
    'https://x/',
    '/a?b/',
    '/a#b/',
    '/a b/',
  ])('rejects %s', (value) => {
    expect(() => resolveBase({ CHRONOGRAPH_BASE: value })).toThrow(JSON.stringify(value));
  });
});
