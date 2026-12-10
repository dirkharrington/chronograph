import { describe, expect, it } from 'vitest';
import { resolveShortcut, type KeyLike, type ShortcutContext } from './shortcuts';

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
