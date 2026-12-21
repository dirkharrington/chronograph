import { describe, expect, it } from 'vitest';
import {
  ESC_STOP_GRACE_MS,
  resolveShortcut,
  restartKeyShortcuts,
  shortcutTimer,
  type KeyLike,
  type ShortcutContext,
} from './shortcuts';

const key = (k: string, extra: Partial<KeyLike> = {}): KeyLike => ({
  key: k,
  code: '',
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  repeat: false,
  isComposing: false,
  ...extra,
});
const ctx = (extra: Partial<ShortcutContext> = {}): ShortcutContext => ({
  target: 'other',
  modalOpen: false,
  status: 'idle',
  altDigits: true,
  focusView: false,
  ...extra,
});

describe('printable characters', () => {
  it('focus the bar and insert the character from non-text targets', () => {
    expect(resolveShortcut(key('t'), ctx())).toEqual({ type: 'focusBar', insert: 't' });
    expect(resolveShortcut(key('5'), ctx({ target: 'interactive' }))).toEqual({
      type: 'focusBar',
      insert: '5',
    });
    expect(resolveShortcut(key('T', { shiftKey: true }), ctx({ status: 'running' }))).toEqual({
      type: 'focusBar',
      insert: 'T',
    });
  });
  it('are left alone in text fields and the bar', () => {
    expect(resolveShortcut(key('t'), ctx({ target: 'command-bar' }))).toBeNull();
    expect(resolveShortcut(key('t'), ctx({ target: 'text-input' }))).toBeNull();
  });
  it('are left alone in a modal', () => {
    expect(resolveShortcut(key('t'), ctx({ modalOpen: true }))).toBeNull();
  });
  it('are left alone with Ctrl, Meta or Alt', () => {
    expect(resolveShortcut(key('c', { ctrlKey: true }), ctx())).toBeNull();
    expect(resolveShortcut(key('c', { metaKey: true }), ctx())).toBeNull();
    expect(resolveShortcut(key('c', { altKey: true }), ctx())).toBeNull();
  });
  it('ignore named keys', () => {
    expect(resolveShortcut(key('Tab'), ctx())).toBeNull();
    expect(resolveShortcut(key('ArrowDown'), ctx())).toBeNull();
  });
  it('ignore IME composition', () => {
    expect(resolveShortcut(key('t', { isComposing: true }), ctx())).toBeNull();
  });
});

describe('slash', () => {
  it('focuses the bar without inserting', () => {
    expect(resolveShortcut(key('/'), ctx())).toEqual({ type: 'focusBar', insert: null });
    expect(resolveShortcut(key('/'), ctx({ target: 'interactive' }))).toEqual({
      type: 'focusBar',
      insert: null,
    });
  });
  it('is left alone in text fields, the bar and modals', () => {
    expect(resolveShortcut(key('/'), ctx({ target: 'command-bar' }))).toBeNull();
    expect(resolveShortcut(key('/'), ctx({ target: 'text-input' }))).toBeNull();
    expect(resolveShortcut(key('/'), ctx({ modalOpen: true }))).toBeNull();
  });
});

describe('Enter', () => {
  it('is handled by the bar, never globally', () => {
    expect(resolveShortcut(key('Enter'), ctx({ target: 'command-bar' }))).toBeNull();
    expect(resolveShortcut(key('Enter'), ctx())).toBeNull();
  });
});

describe('Space', () => {
  it.each(['running', 'paused'] as const)('toggles pause when %s', (status) => {
    expect(resolveShortcut(key(' '), ctx({ status }))).toEqual({ type: 'togglePause' });
  });
  it.each(['idle', 'ringing'] as const)('does nothing when %s', (status) => {
    expect(resolveShortcut(key(' '), ctx({ status }))).toBeNull();
  });
  it.each(['interactive', 'text-input', 'command-bar'] as const)('is ignored on %s', (target) => {
    expect(resolveShortcut(key(' '), ctx({ target, status: 'running' }))).toBeNull();
  });
  it('is ignored on key repeat, in a modal and with Ctrl', () => {
    expect(resolveShortcut(key(' ', { repeat: true }), ctx({ status: 'running' }))).toBeNull();
    expect(resolveShortcut(key(' '), ctx({ status: 'running', modalOpen: true }))).toBeNull();
    expect(resolveShortcut(key(' ', { ctrlKey: true }), ctx({ status: 'running' }))).toBeNull();
  });
  it('never becomes a printable insert', () => {
    expect(resolveShortcut(key(' '), ctx())).toBeNull();
  });
});

describe('Escape', () => {
  it.each(['running', 'paused'] as const)('stops when %s and outside the bar', (status) => {
    expect(resolveShortcut(key('Escape'), ctx({ status }))).toEqual({ type: 'stop' });
    expect(resolveShortcut(key('Escape'), ctx({ status, target: 'interactive' }))).toEqual({
      type: 'stop',
    });
  });
  it('does nothing when idle or ringing', () => {
    expect(resolveShortcut(key('Escape'), ctx())).toBeNull();
    expect(resolveShortcut(key('Escape'), ctx({ status: 'ringing' }))).toBeNull();
  });
  it('is left to the bar inside the bar', () => {
    expect(
      resolveShortcut(key('Escape'), ctx({ target: 'command-bar', status: 'running' })),
    ).toBeNull();
  });
  it('is left to the dialog when a modal is open', () => {
    expect(resolveShortcut(key('Escape'), ctx({ modalOpen: true, status: 'running' }))).toBeNull();
  });
});

describe('Alt+digit', () => {
  const alt = (code: string, extra: Partial<KeyLike> = {}) =>
    // The key value is what Option+1 types on a US Mac; matching is on code, so it must not matter.
    key('¡', { code, altKey: true, ...extra });

  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9])('Alt+%i restarts recent %i', (n) => {
    expect(resolveShortcut(alt(`Digit${n}`), ctx())).toEqual({
      type: 'restartRecent',
      index: n - 1,
    });
  });
  it('Alt+0 restarts the 10th', () => {
    expect(resolveShortcut(alt('Digit0'), ctx())).toEqual({ type: 'restartRecent', index: 9 });
  });
  it('matches on code, not key (Option on Mac changes key)', () => {
    expect(resolveShortcut(key('1', { altKey: true, code: 'KeyA' }), ctx())).toBeNull();
  });
  it('works in every target and status, including the bar', () => {
    for (const target of ['command-bar', 'text-input', 'interactive', 'other'] as const) {
      for (const status of ['idle', 'running', 'paused', 'ringing'] as const) {
        expect(resolveShortcut(alt('Digit2'), ctx({ target, status }))).toEqual({
          type: 'restartRecent',
          index: 1,
        });
      }
    }
  });
  it('is ignored in a modal, during IME composition and on repeat', () => {
    expect(resolveShortcut(alt('Digit1'), ctx({ modalOpen: true }))).toBeNull();
    expect(resolveShortcut(alt('Digit1', { isComposing: true }), ctx())).toBeNull();
    expect(resolveShortcut(alt('Digit1', { repeat: true }), ctx())).toBeNull();
  });
  it('is ignored with Ctrl or Meta, and without Alt', () => {
    expect(resolveShortcut(alt('Digit1', { ctrlKey: true }), ctx())).toBeNull();
    expect(resolveShortcut(alt('Digit1', { metaKey: true }), ctx())).toBeNull();
    expect(resolveShortcut(key('1', { code: 'Digit1' }), ctx({ target: 'text-input' }))).toBeNull();
  });
  it('ignores other Alt combinations', () => {
    expect(resolveShortcut(key('Escape', { altKey: true }), ctx({ status: 'running' }))).toBeNull();
  });
});

describe('IME composing', () => {
  it('ignores every shortcut', () => {
    const composing = { isComposing: true };
    expect(resolveShortcut(key(' ', composing), ctx({ status: 'running' }))).toBeNull();
    expect(resolveShortcut(key('Escape', composing), ctx({ status: 'running' }))).toBeNull();
    expect(resolveShortcut(key('/', composing), ctx())).toBeNull();
  });
});

describe('Alt+Shift+digit (B8)', () => {
  const altShift = (code: string, k = '!', extra: Partial<KeyLike> = {}) =>
    key(k, { code, altKey: true, shiftKey: true, ...extra });
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

  // One physical key, four key values: US Shift, US Mac Option+Shift, AZERTY with Shift and AZERTY without.
  it.each(['!', '\u2044', '1', '&'])(
    'restarts card N for key %s, any target, status, altDigits',
    (k) => {
      for (const altDigits of [true, false]) {
        for (const target of ['other', 'interactive', 'text-input', 'command-bar'] as const) {
          for (const status of ['idle', 'running', 'paused', 'ringing'] as const) {
            digits.forEach((n, i) => {
              expect(
                resolveShortcut(altShift(`Digit${n}`, k), ctx({ altDigits, target, status })),
              ).toEqual({ type: 'restartRecent', index: i });
            });
          }
        }
      }
    },
  );
  it('plain Alt+digit needs altDigits (positive controls: altDigits true, and Alt+Shift)', () => {
    const plain = key('1', { code: 'Digit1', altKey: true });
    expect(resolveShortcut(plain, ctx({ altDigits: true }))).toEqual({
      type: 'restartRecent',
      index: 0,
    });
    expect(resolveShortcut(plain, ctx({ altDigits: false }))).toBeNull();
    expect(resolveShortcut(altShift('Digit1'), ctx({ altDigits: false }))).toEqual({
      type: 'restartRecent',
      index: 0,
    });
  });
  it('is ignored on repeat, composing, modal, Ctrl, Meta, numpad and non-digit codes', () => {
    expect(resolveShortcut(altShift('Digit1'), ctx())).not.toBeNull();
    expect(resolveShortcut(altShift('Digit1', '!', { repeat: true }), ctx())).toBeNull();
    expect(resolveShortcut(altShift('Digit1', '!', { isComposing: true }), ctx())).toBeNull();
    expect(resolveShortcut(altShift('Digit1'), ctx({ modalOpen: true }))).toBeNull();
    expect(resolveShortcut(altShift('Digit1', '!', { ctrlKey: true }), ctx())).toBeNull();
    expect(resolveShortcut(altShift('Digit1', '!', { metaKey: true }), ctx())).toBeNull();
    expect(resolveShortcut(altShift('Numpad1', '1'), ctx())).toBeNull();
    expect(resolveShortcut(altShift('KeyA', 'A'), ctx())).toBeNull();
  });
  it('Shift+Digit1 without Alt still types into the bar', () => {
    expect(resolveShortcut(key('!', { code: 'Digit1', shiftKey: true }), ctx())).toEqual({
      type: 'focusBar',
      insert: '!',
    });
  });
});

describe('focus view (B9)', () => {
  const targets = ['command-bar', 'text-input', 'interactive', 'other'] as const;
  const statuses = ['idle', 'running', 'paused', 'ringing'] as const;
  const altF = (k: string, extra: Partial<KeyLike> = {}) =>
    key(k, { code: 'KeyF', altKey: true, shiftKey: true, ...extra });

  it('Alt+Shift+KeyF toggles for every target, status, key value and focusView', () => {
    // Ï is what Option+Shift+F types on a US Mac.
    for (const k of ['F', 'f', 'Ï'])
      for (const target of targets)
        for (const status of statuses)
          for (const focusView of [true, false])
            expect(resolveShortcut(altF(k), ctx({ target, status, focusView }))).toEqual({
              type: 'toggleFocusView',
            });
  });
  it('Alt+Shift+KeyF is null on repeat, composing, modal, Ctrl and Meta', () => {
    expect(resolveShortcut(altF('F', { repeat: true }), ctx())).toBeNull();
    expect(resolveShortcut(altF('F', { isComposing: true }), ctx())).toBeNull();
    expect(resolveShortcut(altF('F'), ctx({ modalOpen: true }))).toBeNull();
    expect(resolveShortcut(altF('F', { ctrlKey: true }), ctx())).toBeNull();
    expect(resolveShortcut(altF('F', { metaKey: true }), ctx())).toBeNull();
  });
  it('plain Alt+KeyF is null; Shift+KeyF types into the bar', () => {
    expect(resolveShortcut(altF('f', { shiftKey: false }), ctx())).toBeNull();
    expect(resolveShortcut(key('F', { code: 'KeyF', shiftKey: true }), ctx())).toEqual({
      type: 'focusBar',
      insert: 'F',
    });
  });
  it('Esc in focus view leaves for every target and status, and never stops', () => {
    for (const target of targets)
      for (const status of statuses)
        expect(resolveShortcut(key('Escape'), ctx({ target, status, focusView: true }))).toEqual({
          type: 'leaveFocusView',
        });
    for (const target of ['text-input', 'interactive', 'other'] as const)
      expect(resolveShortcut(key('Escape'), ctx({ target, status: 'running' }))).toEqual({
        type: 'stop',
      });
  });
  it('Esc with repeat is null in and out of focus view', () => {
    const e = key('Escape', { repeat: true });
    expect(resolveShortcut(e, ctx({ status: 'running', focusView: true }))).toBeNull();
    expect(resolveShortcut(e, ctx({ status: 'running' }))).toBeNull();
    expect(resolveShortcut(key('Escape'), ctx({ status: 'running' }))).toEqual({ type: 'stop' });
  });
  it('printable keys and slash do nothing in focus view; Space and Alt+Shift+digit still work', () => {
    const inView = ctx({ focusView: true });
    for (const k of ['a', '5', '/']) expect(resolveShortcut(key(k), inView)).toBeNull();
    expect(resolveShortcut(key('a'), ctx())).toEqual({ type: 'focusBar', insert: 'a' });
    expect(resolveShortcut(key('/'), ctx())).toEqual({ type: 'focusBar', insert: null });
    expect(resolveShortcut(key(' '), { ...inView, status: 'running' })).toEqual({
      type: 'togglePause',
    });
    expect(
      resolveShortcut(key('!', { code: 'Digit1', altKey: true, shiftKey: true }), inView),
    ).toEqual({ type: 'restartRecent', index: 0 });
  });
});

describe('restartKeyShortcuts', () => {
  it('lists both bindings, or only Alt+Shift where Alt+digit is taken', () => {
    expect(restartKeyShortcuts(0, true)).toBe('Alt+Shift+1 Alt+1');
    expect(restartKeyShortcuts(0, false)).toBe('Alt+Shift+1');
    expect(restartKeyShortcuts(8, true)).toBe('Alt+Shift+9 Alt+9');
    expect(restartKeyShortcuts(9, true)).toBe('Alt+Shift+0 Alt+0');
    expect(restartKeyShortcuts(9, false)).toBe('Alt+Shift+0');
  });
  it('returns null outside 0..9', () => {
    for (const bad of [-1, 10, 1.5, Number.NaN]) expect(restartKeyShortcuts(bad, true)).toBeNull();
  });
});

describe('shortcutTimer (B16h)', () => {
  const t = (id: string) => ({ id, state: { status: 'idle' } as never });
  it('none for no timers, whatever has focus', () => {
    expect(shortcutTimer([], null)).toBeNull();
    expect(shortcutTimer([], 'a')).toBeNull();
  });
  it('one timer is selected with any focus (positive control for the several case)', () => {
    expect(shortcutTimer([t('a')], null)?.id).toBe('a');
    expect(shortcutTimer([t('a')], 'zzz')?.id).toBe('a');
  });
  it('several: the focused tile, else none', () => {
    const set = [t('a'), t('b'), t('c')];
    expect(shortcutTimer(set, 'b')?.id).toBe('b');
    expect(shortcutTimer(set, null)).toBeNull();
    expect(shortcutTimer(set, 'zzz')).toBeNull();
  });
  it('the grace is one second', () => {
    expect(ESC_STOP_GRACE_MS).toBe(1_000);
  });
});
