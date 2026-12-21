/* eslint-disable @typescript-eslint/unbound-method -- store and controller methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useEffect } from 'react';
import { flushSync } from 'react-dom';
import { useServices } from '../app/services';
import { useRecents } from '../recents/useRecents';
import { focusTimer } from '../timer/focusTimer';
import { useTimerActions } from '../timer/useTimer';
import {
  ESC_STOP_GRACE_MS,
  resolveShortcut,
  shortcutTimer,
  type ShortcutContext,
} from './shortcuts';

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

/** The id of the tile holding the event target, or null when focus is in no tile. */
function tileId(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  return target.closest<HTMLElement>('[data-timer-id]')?.dataset['timerId'] ?? null;
}

/** Document-level keyboard shortcuts (design 2.3); `resolveShortcut` decides, this hook acts. */
export function useGlobalShortcuts(): void {
  const { timer, device, focusView, clock } = useServices();
  const altDigits = !device.altDigitsTaken;
  const { restart } = useRecents();
  const { togglePause, stop } = useTimerActions();

  useEffect(() => {
    // Timer status and focus view are read inside the listener, never captured at render, so the Esc that leaves focus
    // view still sees it on (design 3.14.3, rule 1).
    const onKeyDown = (event: KeyboardEvent): void => {
      const snapshot = timer.getSnapshot();
      const selected = shortcutTimer(snapshot.timers, tileId(event.target));
      const action = resolveShortcut(event, {
        target: targetKind(event.target),
        modalOpen: document.querySelector('dialog[open]') !== null,
        status: selected?.state.status ?? 'idle',
        altDigits,
        focusView: focusView.keysInFocusView(),
      });
      if (action === null) return;
      // Grace after any drop in the timer count: an Esc that would stop is ignored, not prevented (design 3.17.5).
      // A negative age (the wall clock stepped back since the drop) is no grace.
      const sinceDrop = snapshot.lastDropAtMs === null ? -1 : clock.now() - snapshot.lastDropAtMs;
      if (action.type === 'stop' && sinceDrop >= 0 && sinceDrop < ESC_STOP_GRACE_MS) {
        return;
      }
      event.preventDefault();
      if (action.type === 'focusBar') focusBar(action.insert);
      else if (action.type === 'togglePause') togglePause(selected!.id);
      else if (action.type === 'stop') {
        // Focus moves once the stopped tile is gone, so it never falls to the body (design 3.17.6).
        flushSync(() => {
          stop(selected!.id);
        });
        focusTimer();
      } else if (action.type === 'toggleFocusView') {
        if (!focusView.leave()) focusView.enter();
      } else if (action.type === 'leaveFocusView') focusView.leave();
      else restart(action.index);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [timer, focusView, clock, altDigits, restart, togglePause, stop]);
}
