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
}

export type ShortcutAction =
  | { readonly type: 'focusBar'; readonly insert: string | null }
  | { readonly type: 'togglePause' }
  | { readonly type: 'stop' }
  | { readonly type: 'restartRecent'; readonly index: number };

const DIGIT_CODE = /^Digit([0-9])$/;

export function resolveShortcut(event: KeyLike, ctx: ShortcutContext): ShortcutAction | null {
  if (event.isComposing || ctx.modalOpen) return null;

  // Alt+Shift+digit always, Alt+digit when ctx.altDigits: anywhere, including the bar. Ignored on key repeat.
  if (event.altKey && !event.ctrlKey && !event.metaKey) {
    const digit = DIGIT_CODE.exec(event.code)?.[1];
    if (digit === undefined || event.repeat || !(event.shiftKey || ctx.altDigits)) return null;
    return { type: 'restartRecent', index: (Number(digit) + 9) % 10 };
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return null;

  const active = ctx.status === 'running' || ctx.status === 'paused';

  if (event.key === 'Escape') {
    // In the bar, Esc clears and blurs: handled by the bar itself.
    return ctx.target !== 'command-bar' && active ? { type: 'stop' } : null;
  }

  if (event.key === ' ') {
    return ctx.target === 'other' && active && !event.repeat ? { type: 'togglePause' } : null;
  }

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
