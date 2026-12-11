import { describe, expect, it } from 'vitest';
import { isFramed } from './frameGuard';

describe('isFramed', () => {
  it('is false when top is self', () => {
    const me = {};
    expect(isFramed({ top: me, self: me })).toBe(false);
  });
  it('is true when top is another window', () => {
    expect(isFramed({ top: {}, self: {} })).toBe(true);
  });
  it('is true when top is null', () => {
    expect(isFramed({ top: null, self: {} })).toBe(true);
  });
  it('is true when reading top throws', () => {
    const win = {
      self: {},
      get top(): unknown {
        throw new Error('blocked');
      },
    };
    expect(isFramed(win)).toBe(true);
  });
});
