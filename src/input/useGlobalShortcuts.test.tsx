import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { createTimerController } from '../timer/timerController';
import { createAppStorage } from '../storage/appStorage';
import { createFakeUuids } from '../test/fakes/fakeIds';
import { ManualScheduler } from '../test/fakes/manualScheduler';
import { FakeVisibility } from '../test/fakes/fakeVisibility';
import { createFakeFullscreen } from '../test/fakes/fullscreen';
import { createHarness, type Harness } from '../test/fakes/services';
import { useTimerActions, useTimers } from '../timer/useTimer';
import { useGlobalShortcuts } from './useGlobalShortcuts';

function Page() {
  useGlobalShortcuts();
  const [value, setValue] = useState('');
  const status = useTimers().timers[0]?.state.status ?? 'idle';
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

const device = (altDigitsTaken: boolean) => ({
  appleTouch: false,
  mobile: false,
  audioSession: false,
  altDigitsTaken,
});

function setup(altDigitsTaken = false, cards = 1): Harness {
  const h = createHarness(undefined, { device: device(altDigitsTaken) });
  for (let i = cards; i >= 1; i--)
    h.services.recents.add({ label: `tea${i}`, durationSeconds: 240 + i });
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

  it('prevents default for Alt+digit and Alt+Shift+digit when Alt+digit is free', () => {
    setup(false, 3);
    const seen: boolean[] = [];
    const spy = (e: KeyboardEvent) => {
      if (e.code === 'Digit1') seen.push(e.defaultPrevented);
    };
    // A window listener runs after the hook's document listener, so it sees whether preventDefault was called.
    window.addEventListener('keydown', spy);
    for (const shiftKey of [false, true]) {
      act(() => {
        document.body.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: '1',
            code: 'Digit1',
            altKey: true,
            shiftKey,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
      expect(status()).toBe('running');
      act(() => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      });
    }
    window.removeEventListener('keydown', spy);
    expect(seen).toEqual([true, true]);
  });

  it('where Alt+digit is taken, leaves it alone but Alt+Shift+digit restarts (positive control)', () => {
    setup(true, 3);
    const seen: boolean[] = [];
    const spy = (e: KeyboardEvent) => {
      if (e.code === 'Digit1') seen.push(e.defaultPrevented);
    };
    window.addEventListener('keydown', spy);
    const press = (shiftKey: boolean) =>
      act(() => {
        document.body.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: '1',
            code: 'Digit1',
            altKey: true,
            shiftKey,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
    press(false);
    expect(status()).toBe('idle');
    expect(seen).toEqual([false]);
    press(true);
    expect(status()).toBe('running');
    expect(seen).toEqual([false, true]);
    window.removeEventListener('keydown', spy);
  });

  it('Alt+Shift+digit in the bar restarts that card and types nothing', () => {
    const h = setup(true, 3);
    bar().focus();
    const event = new KeyboardEvent('keydown', {
      key: '@',
      code: 'Digit2',
      altKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      bar().dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(bar()).toHaveValue('');
    expect(h.state()).toMatchObject({
      status: 'running',
      timer: { label: 'tea2' },
    });
  });

  it('Space toggles pause on a non-interactive target, not on a button or an input', async () => {
    const user = userEvent.setup();
    const h = setup();
    act(() => {
      h.services.timer.start({ label: null, durationSeconds: 60 });
    });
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
    const start = () =>
      act(() => {
        h.services.timer.start({ label: null, durationSeconds: 60 });
      });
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
    act(() => {
      h.services.timer.start({ label: null, durationSeconds: 60 });
    });
    // The hook only looks for an open dialog element, so the attribute stands in for opening a modal.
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
    act(() => {
      h.services.timer.start({ label: null, durationSeconds: 60 });
    });
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); // not through document
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); // target is document
    });
    expect(h.state().status).toBe('idle');
    unmount();
    act(() => {
      h.services.timer.start({ label: null, durationSeconds: 60 });
    });
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(h.state().status).toBe('running');
  });
});

describe('focus view keys (B9)', () => {
  function setupFocus() {
    const fs = createFakeFullscreen(true);
    const h = createHarness(undefined, { fullscreen: fs });
    render(<Page />, { wrapper: h.Wrapper });
    act(() => {
      h.services.timer.start({ label: 'tea', durationSeconds: 240 });
    });
    const seen: boolean[] = [];
    const spy = (e: KeyboardEvent) => seen.push(e.defaultPrevented);
    window.addEventListener('keydown', spy);
    const press = (init: KeyboardEventInit) =>
      act(() => {
        document.body.dispatchEvent(
          new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }),
        );
      });
    const esc = (repeat = false) => press({ key: 'Escape', code: 'Escape', repeat });
    const altShiftF = () => press({ key: 'F', code: 'KeyF', altKey: true, shiftKey: true });
    const run = () => h.state().status;
    return { h, fs, seen, esc, altShiftF, press, run, spy };
  }

  it('Alt+Shift+F enters and leaves, prevented, requesting fullscreen once', () => {
    const { h, fs, seen, altShiftF, spy } = setupFocus();
    altShiftF();
    expect(h.services.focusView.getSnapshot().on).toBe(true);
    expect(fs.requests).toBe(1);
    altShiftF();
    expect(h.services.focusView.getSnapshot().on).toBe(false);
    expect(seen).toEqual([true, true]);
    window.removeEventListener('keydown', spy);
  });

  it('Esc in focus view only leaves; a second Esc stops', () => {
    const { h, seen, esc, altShiftF, run, spy } = setupFocus();
    altShiftF();
    seen.length = 0;
    esc();
    expect(h.services.focusView.getSnapshot().on).toBe(false);
    expect(run()).toBe('running');
    expect(seen).toEqual([true]);
    esc();
    expect(run()).toBe('idle');
    window.removeEventListener('keydown', spy);
  });

  it('browser exit first: Esc inside the grace leaves the timer running, after it stops', async () => {
    const { h, fs, esc, altShiftF, run, spy } = setupFocus();
    altShiftF();
    await act(() => fs.settle(true));
    fs.active = false;
    act(() => fs.emitChange());
    h.clock.advance(500);
    esc();
    expect(run()).toBe('running');
    h.clock.advance(500);
    esc();
    expect(run()).toBe('idle');
    window.removeEventListener('keydown', spy);
  });

  it('Esc first, then the browser exit: off, exit called once, timer running', async () => {
    const { h, fs, esc, altShiftF, run, spy } = setupFocus();
    altShiftF();
    await act(() => fs.settle(true));
    esc();
    expect(fs.exits).toBe(1);
    fs.active = false;
    act(() => fs.emitChange());
    expect(h.services.focusView.getSnapshot().on).toBe(false);
    expect(fs.exits).toBe(1);
    expect(run()).toBe('running');
    window.removeEventListener('keydown', spy);
  });

  it('a held Esc leaves once and never stops', () => {
    const { h, esc, altShiftF, run, spy } = setupFocus();
    altShiftF();
    esc();
    for (let i = 0; i < 5; i++) esc(true);
    expect(h.services.focusView.getSnapshot().on).toBe(false);
    expect(run()).toBe('running');
    window.removeEventListener('keydown', spy);
  });

  it('typing does nothing in focus view and is not prevented', () => {
    const { seen, altShiftF, press, spy } = setupFocus();
    altShiftF();
    seen.length = 0;
    press({ key: 'a', code: 'KeyA' });
    expect(bar()).toHaveValue('');
    expect(seen).toEqual([false]);
    window.removeEventListener('keydown', spy);
    seen.length = 0;
  });
});

describe('several timers (B16h)', () => {
  function Tiles() {
    useGlobalShortcuts();
    const { timers } = useTimers();
    const actions = useTimerActions();
    return (
      <div>
        <p data-testid="outside">outside</p>
        {timers.length > 1 ? (
          <h1 id="timers-heading" tabIndex={-1}>
            {timers.length} timers
          </h1>
        ) : null}
        {timers.map((view) => (
          <section key={view.id} data-timer-id={view.id} tabIndex={-1} aria-label={view.id}>
            <p data-testid={`status-${view.id}`}>{view.state.status}</p>
            <button type="button" aria-label={`Pause ${view.id}`}>
              Pause
            </button>
            <button type="button" onClick={() => actions.stop(view.id)}>
              Stop {view.id}
            </button>
          </section>
        ))}
      </div>
    );
  }

  function setupMany(count: number) {
    const h = createHarness();
    render(<Tiles />, { wrapper: h.Wrapper });
    const ids: string[] = [];
    for (let i = 0; i < count; i++) {
      act(() => {
        const r = h.services.timer.start({ label: `t${i + 1}`, durationSeconds: 600 + i });
        if (r.status !== 'started') throw new Error('not started');
        ids.push(r.id);
      });
      h.clock.advance(1_500); // past the repeated-start guard
    }
    const tile = (n: number) => document.querySelector<HTMLElement>(`[data-timer-id="${ids[n]}"]`)!;
    const statusOf = (id: string) =>
      h.services.timer.getSnapshot().timers.find((v) => v.id === id)?.state.status;
    const esc = (target: HTMLElement) => {
      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        target.dispatchEvent(event);
      });
      return event;
    };
    return { h, ids, tile, statusOf, esc };
  }

  it('Space on tile 2 toggles only tile 2', async () => {
    const user = userEvent.setup();
    const { ids, tile, statusOf } = setupMany(3);
    tile(1).focus();
    await user.keyboard(' ');
    expect([0, 1, 2].map((i) => statusOf(ids[i]!))).toEqual(['running', 'paused', 'running']);
  });

  it('Esc on tile 2 Pause stops only tile 2, focus is on the heading, a second Esc stops nothing', () => {
    const { h, ids, tile, statusOf, esc } = setupMany(3);
    const pause = tile(1).querySelector('button')!;
    pause.focus();
    expect(esc(pause).defaultPrevented).toBe(true);
    expect(statusOf(ids[1]!)).toBeUndefined();
    expect(statusOf(ids[0]!)).toBe('running');
    expect(statusOf(ids[2]!)).toBe('running');
    expect(document.getElementById('timers-heading')).toHaveFocus();
    expect(esc(document.activeElement as HTMLElement).defaultPrevented).toBe(false);
    tile(0).focus();
    h.clock.advance(100);
    expect(esc(tile(0)).defaultPrevented).toBe(false);
    expect(statusOf(ids[0]!)).toBe('running');
    // positive control: after the grace, Esc on a tile stops it
    h.clock.advance(1_000);
    expect(esc(tile(0)).defaultPrevented).toBe(true);
    expect(statusOf(ids[0]!)).toBeUndefined();
  });

  it('Esc on body with several does nothing and is not prevented; with one timer it stops', () => {
    const many = setupMany(2);
    const e = many.esc(document.body);
    expect(e.defaultPrevented).toBe(false);
    expect(many.statusOf(many.ids[0]!)).toBe('running');
    expect(many.statusOf(many.ids[1]!)).toBe('running');
    cleanup();
    const one = setupMany(1);
    expect(one.esc(document.body).defaultPrevented).toBe(true);
    expect(one.statusOf(one.ids[0]!)).toBeUndefined();
  });

  it('grace: stop tile 1 of 2, Esc at +500 ms does nothing, at +1000 ms stops', () => {
    const { h, ids, tile, statusOf, esc } = setupMany(2);
    act(() => {
      h.services.timer.stop(ids[0]!);
    });
    h.clock.advance(500);
    tile(1).focus();
    expect(esc(tile(1)).defaultPrevented).toBe(false);
    expect(statusOf(ids[1]!)).toBe('running');
    h.clock.advance(500);
    expect(esc(tile(1)).defaultPrevented).toBe(true);
    expect(statusOf(ids[1]!)).toBeUndefined();
  });

  it('a wall clock step back after a drop does not extend the grace (positive control: no step, Esc within 1 s ignored)', () => {
    const { h, ids, tile, statusOf, esc } = setupMany(2);
    act(() => {
      h.services.timer.stop(ids[0]!);
    });
    h.clock.advance(300);
    tile(1).focus();
    // positive control: within 1 s and no step, the Esc is ignored
    expect(esc(tile(1)).defaultPrevented).toBe(false);
    expect(statusOf(ids[1]!)).toBe('running');
    h.clock.advance(600_000);
    h.clock.advance(-3_600_000);
    expect(esc(tile(1)).defaultPrevented).toBe(true);
    expect(statusOf(ids[1]!)).toBeUndefined();
  });

  it('a start clears the grace', () => {
    const { h, ids, tile, statusOf, esc } = setupMany(2);
    act(() => {
      h.services.timer.stop(ids[0]!);
    });
    expect(h.services.timer.getSnapshot().lastDropAtMs).not.toBeNull();
    act(() => {
      h.services.timer.start({ label: 'n', durationSeconds: 60 });
    });
    // no time has passed since the drop, yet the start cleared the grace, so Esc stops at once
    expect(h.services.timer.getSnapshot().lastDropAtMs).toBeNull();
    expect(esc(tile(1)).defaultPrevented).toBe(true);
    expect(statusOf(ids[1]!)).toBeUndefined();
  });

  it('grace after another tab stops the timer holding focus', () => {
    const { h, ids, tile, statusOf, esc } = setupMany(2);
    const pauseX = tile(0).querySelector('button')!;
    pauseX.focus();
    // a second controller on the same backend stops X and delivers the storage event
    const other = createTimerController({
      clock: h.clock,
      scheduler: new ManualScheduler(h.clock),
      visibility: new FakeVisibility(),
      storage: createAppStorage({
        getBackend: () => h.backend,
        events: { onStorage: () => () => undefined },
      }),
      newId: createFakeUuids('30000000'),
      onRingingChange: () => undefined,
    });
    other.stop(ids[0]!);
    act(() => {
      h.events.emit('chronograph.timers', null);
    });
    expect(document.querySelector(`[data-timer-id="${ids[0]!}"]`)).toBeNull();
    expect(document.body).toHaveFocus();
    h.clock.advance(500);
    expect(esc(document.body).defaultPrevented).toBe(false);
    expect(statusOf(ids[1]!)).toBe('running');
    h.clock.advance(500);
    expect(esc(document.body).defaultPrevented).toBe(true);
    expect(statusOf(ids[1]!)).toBeUndefined();
  });
});
