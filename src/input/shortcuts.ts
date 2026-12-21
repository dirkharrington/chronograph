import type { ActiveTimer } from '../domain/timerSet';

// Same union as TimerState['status'] in contracts/modules.md. Declared here because
// src/domain/timerMachine.ts (F2) is not merged yet; structural typing keeps them compatible.
type TimerStatus = 'idle' | 'running' | 'paused' | 'ringing';

export interface KeyLike {
  readonly key: string;
  readonly code: string;
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly repeat: boolean;
  readonly isComposing: boolean;
}

export interface ShortcutContext {
  readonly target: 'command-bar' | 'text-input' | 'interactive' | 'other';
  readonly modalOpen: boolean;
  readonly status: TimerStatus;
  /** Whether plain Alt+digit restarts cards (false where the browser or desktop uses it). */
  readonly altDigits: boolean;
  /** services.focusView.keysInFocusView(), read at keydown: focus view is on, or ended by a fullscreen exit < 1 s ago. */
  readonly focusView: boolean;
}

export type ShortcutAction =
  | { readonly type: 'focusBar'; readonly insert: string | null }
  | { readonly type: 'togglePause' }
  | { readonly type: 'stop' }
  | { readonly type: 'restartRecent'; readonly index: number }
  | { readonly type: 'toggleFocusView' }
  | { readonly type: 'leaveFocusView' };

// Physical key codes, never `key`: `key` changes with layout and modifiers, and Numpad codes must not match so
// Windows Alt codes keep working (design 2.3).
const DIGIT_CODE = /^Digit([0-9])$/;

export function resolveShortcut(event: KeyLike, ctx: ShortcutContext): ShortcutAction | null {
  if (event.isComposing || ctx.modalOpen) return null;

  // Alt+Shift+digit always, Alt+digit when ctx.altDigits: anywhere, including the bar. Ignored on key repeat.
  // Ctrl is excluded because Windows reports a right Alt used as AltGr as Ctrl+Alt (design 2.3).
  if (event.altKey && !event.ctrlKey && !event.metaKey) {
    if (event.code === 'KeyF')
      return event.shiftKey && !event.repeat ? { type: 'toggleFocusView' } : null;
    const digit = DIGIT_CODE.exec(event.code)?.[1];
    if (digit === undefined || event.repeat || !(event.shiftKey || ctx.altDigits)) return null;
    // Digit1 restarts the first card (index 0) and Digit0 the tenth (index 9), as the keys sit on the keyboard.
    return { type: 'restartRecent', index: (Number(digit) + 9) % 10 };
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return null;

  const active = ctx.status === 'running' || ctx.status === 'paused';

  if (event.key === 'Escape') {
    // Holding Esc must not leave focus view and then stop the timer.
    if (event.repeat) return null;
    if (ctx.focusView) return { type: 'leaveFocusView' };
    // In the bar, Esc clears and blurs: handled by the bar itself.
    return ctx.target !== 'command-bar' && active ? { type: 'stop' } : null;
  }

  if (event.key === ' ') {
    return ctx.target === 'other' && active && !event.repeat ? { type: 'togglePause' } : null;
  }

  if (ctx.focusView) return null; // the bar is hidden: typing would go nowhere visible
  const outsideTextField = ctx.target === 'other' || ctx.target === 'interactive';
  if (!outsideTextField) return null;
  if (event.key === '/') return { type: 'focusBar', insert: null };
  if (event.key.length === 1) return { type: 'focusBar', insert: event.key };
  return null;
}

/** The aria-keyshortcuts value of the Restart button of card `index` (0..9); null for any other value. */
export function restartKeyShortcuts(index: number, altDigits: boolean): string | null {
  if (!Number.isInteger(index) || index < 0 || index > 9) return null;
  const n = (index + 1) % 10;
  return altDigits ? `Alt+Shift+${n} Alt+${n}` : `Alt+Shift+${n}`;
}

/**
 * The timer Space and Esc act on (design 3.17.5). One timer: that timer, whatever has focus. Several: the one whose id
 * is `focusedId` (the `data-timer-id` of the tile holding the event target), else none. No timers: none.
 */
export function shortcutTimer<T extends ActiveTimer>(
  timers: readonly T[],
  focusedId: string | null,
): T | null {
  if (timers.length === 1) return timers[0]!;
  if (focusedId === null) return null;
  return timers.find((timer) => timer.id === focusedId) ?? null;
}

/**
 * An Esc that would stop a timer is dropped for this long after the number of timers drops for any reason, so a double
 * Esc stops one timer and an Esc meant for a timer another tab just stopped never reaches the one left (3.17.5).
 */
export const ESC_STOP_GRACE_MS = 1_000;
