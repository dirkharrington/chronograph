/* eslint-disable @typescript-eslint/unbound-method -- store and controller methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useEffect } from 'react';
import { useServices } from '../app/services';
import { useRecents } from '../recents/useRecents';
import { useTimerActions } from '../timer/useTimer';
import { resolveShortcut, type ShortcutContext } from './shortcuts';

const BAR_INPUT = 'form[aria-label="New timer"] input';
// Input types that take typed characters. Any other input (checkbox, radio, range) falls through to 'interactive'.
const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number']);

function targetKind(target: EventTarget | null): ShortcutContext['target'] {
  if (!(target instanceof HTMLElement)) return 'other';
  if (target.matches(BAR_INPUT)) return 'command-bar';
  if (
    target.isContentEditable ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(target.type))
  ) {
    return 'text-input';
  }
  if (target.closest('button, a[href], input, select, summary, [role="switch"], [role="button"]')) {
    return 'interactive';
  }
  return 'other';
}

/** Appends text to the (React-controlled) bar through the native setter, so React sees an input event. */
function focusBar(insert: string | null): void {
  const bar = document.querySelector<HTMLInputElement>(BAR_INPUT);
  if (bar === null) return;
  bar.focus();
  if (insert === null) return;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(bar, bar.value + insert);
  bar.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Document-level keyboard shortcuts (design 2.3); `resolveShortcut` decides, this hook acts. */
export function useGlobalShortcuts(): void {
  const { timer, device, focusView } = useServices();
  const altDigits = !device.altDigitsTaken;
  const { restart } = useRecents();
  const { togglePause, stop } = useTimerActions();

  useEffect(() => {
    // Timer status and focus view are read inside the listener, never captured at render, so the Esc that leaves focus
    // view still sees it on (design 3.14.3, rule 1).
    const onKeyDown = (event: KeyboardEvent): void => {
      const action = resolveShortcut(event, {
        target: targetKind(event.target),
        modalOpen: document.querySelector('dialog[open]') !== null,
        status: timer.getSnapshot().state.status,
        altDigits,
        focusView: focusView.keysInFocusView(),
      });
      if (action === null) return;
      event.preventDefault();
      if (action.type === 'focusBar') focusBar(action.insert);
      else if (action.type === 'togglePause') togglePause();
      else if (action.type === 'stop') stop();
      else if (action.type === 'toggleFocusView') {
        if (!focusView.leave()) focusView.enter();
      } else if (action.type === 'leaveFocusView') focusView.leave();
      else restart(action.index);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [timer, focusView, altDigits, restart, togglePause, stop]);
}
