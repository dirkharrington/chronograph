import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { createHarness, type Harness } from '../test/fakes/services';
import { useTimer, useTimerActions } from '../timer/useTimer';
import { useGlobalShortcuts } from './useGlobalShortcuts';

function Page() {
  useGlobalShortcuts();
  const [value, setValue] = useState('');
  const status = useTimer().state.status;
  return (
    <div>
      <p data-testid="status">{status}</p>
      <form aria-label="New timer">
        <label>
          Set a timer
          <input value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
      </form>
      <label>
        Notes
        <textarea />
      </label>
      <label>
        Name
        <input type="text" aria-label="Other text" />
      </label>
      <button type="button">Press</button>
      <div contentEditable suppressContentEditableWarning data-testid="editable">
        x
      </div>
      <p data-testid="plain">plain</p>
      <dialog data-testid="dialog" />
    </div>
  );
}

function setup(): Harness {
  const h = createHarness();
  h.services.recents.add({ label: 'tea', durationSeconds: 240 });
  render(<Page />, { wrapper: h.Wrapper });
  return h;
}

const bar = () => screen.getByRole('textbox', { name: 'Set a timer' });
const status = () => screen.getByTestId('status').textContent;

describe('useGlobalShortcuts', () => {
  it('a printable key outside a field focuses the bar and types it; "/" only focuses', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByTestId('plain'));
    await user.keyboard('t');
    expect(bar()).toHaveFocus();
    expect(bar()).toHaveValue('t');
    screen.getByRole('button', { name: 'Press' }).focus();
    await user.keyboard('/');
    expect(bar()).toHaveFocus();
    expect(bar()).toHaveValue('t');
  });

  it('does nothing when the bar is missing', async () => {
    const h = createHarness();
    function NoBar() {
      useGlobalShortcuts();
      return <p>no bar</p>;
    }
    render(<NoBar />, { wrapper: h.Wrapper });
    const user = userEvent.setup();
    await user.keyboard('t');
    expect(document.body).toHaveFocus();
  });

  it('Alt+1 restarts the first recent; Alt+2 with no such card does nothing', async () => {
    const user = userEvent.setup();
    setup();
    await user.keyboard('{Alt>}1{/Alt}');
    expect(status()).toBe('running');
    await user.keyboard('{Escape}');
    expect(status()).toBe('idle');
    await user.keyboard('{Alt>}2{/Alt}');
    expect(status()).toBe('idle');
  });

  it('Space toggles pause on a non-interactive target, not on a button or an input', async () => {
    const user = userEvent.setup();
    const h = setup();
    act(() => h.services.timer.start({ label: null, durationSeconds: 60 }));
    await user.click(screen.getByTestId('plain'));
    await user.keyboard(' ');
    expect(status()).toBe('paused');
    await user.keyboard(' ');
    expect(status()).toBe('running');
    screen.getByRole('button', { name: 'Press' }).focus();
    await user.keyboard(' ');
    expect(status()).toBe('running');
  });

  it('Esc stops from a button, a textarea, another text input and contenteditable, but not in the bar', async () => {
    const user = userEvent.setup();
    const h = setup();
    const start = () => act(() => h.services.timer.start({ label: null, durationSeconds: 60 }));
    for (const el of [
      screen.getByRole('button', { name: 'Press' }),
      screen.getByRole('textbox', { name: 'Notes' }),
      screen.getByRole('textbox', { name: 'Other text' }),
      screen.getByTestId('editable'),
    ]) {
      start();
      el.focus();
      await user.keyboard('{Escape}');
      expect(status()).toBe('idle');
    }
    start();
    bar().focus();
    await user.keyboard('{Escape}');
    expect(status()).toBe('running');
  });

  it('ignores keys while a modal dialog is open', async () => {
    const user = userEvent.setup();
    const h = setup();
    act(() => h.services.timer.start({ label: null, durationSeconds: 60 }));
    screen.getByTestId('dialog').setAttribute('open', '');
    await user.click(screen.getByTestId('plain'));
    await user.keyboard('{Escape}');
    expect(status()).toBe('running');
  });

  it('treats a non-element event target as "other" and removes the listener on unmount', () => {
    const h = createHarness();
    const { unmount } = renderHook(
      () => {
        useGlobalShortcuts();
        return useTimerActions();
      },
      { wrapper: h.Wrapper },
    );
    act(() => h.services.timer.start({ label: null, durationSeconds: 60 }));
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); // not through document
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); // target is document
    });
    expect(h.services.timer.getSnapshot().state.status).toBe('idle');
    unmount();
    act(() => h.services.timer.start({ label: null, durationSeconds: 60 }));
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(h.services.timer.getSnapshot().state.status).toBe('running');
  });
});
