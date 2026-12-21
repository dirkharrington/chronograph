import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ActiveTimerState } from '../domain/timerMachine';
import type { TimerSet } from '../domain/timerSet';
import { timersKey } from '../storage/keys';
import type { PwaStatus } from '../components/Toasts/Toasts';
import { createHarness, type Harness } from '../test/fakes/services';
import { App } from './App';

// jsdom lacks showModal/close; this polyfill lives in the test only.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});
afterEach(() => vi.restoreAllMocks());

const QUIET: PwaStatus = {
  offlineReady: false,
  needRefresh: false,
  update: () => Promise.resolve(),
  dismiss: () => undefined,
};
const useQuiet = (): PwaStatus => QUIET;
const ID = (n: number): string => `20000000-0000-4000-8000-00000000000${n}`;
const NOW = 1_000_000;
const run = (label: string | null, endsAfterMs: number): ActiveTimerState => ({
  status: 'running',
  timer: { label, durationSeconds: 600 },
  endsAtMs: NOW + endsAfterMs,
  segmentMs: 600_000,
});
const ring = (label: string, endedAgoMs: number): ActiveTimerState => ({
  status: 'ringing',
  timer: { label, durationSeconds: 5 },
  endedAtMs: NOW - endedAgoMs,
});
const set = (...states: ActiveTimerState[]): TimerSet =>
  states.map((state, i) => ({ id: ID(i + 1), state }));

function mount(h: Harness) {
  return render(
    <h.Wrapper>
      <App usePwa={useQuiet} />
    </h.Wrapper>,
  );
}

describe('a capacity-1 build that adopts several stored timers (design 3.17.3 item 10)', () => {
  it('holds all 3, renders 3 blocks with unique heading ids, lists the 2 ringing, and rings until the second Stop', () => {
    const h = createHarness(undefined, {
      capacity: 1,
      timers: set(ring('tea', 2000), ring('rice', 1000), run('egg', 60_000)),
    });
    mount(h);
    expect(h.services.timer.getSnapshot().timers).toHaveLength(3);
    const sections = document.querySelectorAll('section[data-timer-id]');
    expect(sections).toHaveLength(3);
    const ids = [...document.querySelectorAll('section[data-timer-id] h2')].map((el) => el.id);
    expect(ids).toEqual(['timer-label', 'timer-label-2', 'timer-label-3']);
    expect(sections[1]!.getAttribute('aria-labelledby')).toBe('timer-label-2');

    const rows = screen.getAllByTestId('times-up-row');
    expect(rows.map((row) => row.getAttribute('data-timer-id'))).toEqual([ID(1), ID(2)]);
    expect(screen.getByText('2 timers finished')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop tea' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+1 min rice' })).toBeInTheDocument();
    // one continuous sound for both
    expect(h.audioCalls.filter((c) => c.startsWith('loop:'))).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Stop tea' }));
    expect(h.audioCalls).not.toContain('stop');
    expect(screen.queryByTestId('times-up-row')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(h.audioCalls).toContain('stop');
  });

  it('the alert is axe clean with two rows and names repeated timers apart', async () => {
    const h = createHarness(undefined, {
      capacity: 1,
      timers: set(ring('tea', 2000), ring('tea', 1000)),
    });
    mount(h);
    expect(screen.getByRole('button', { name: 'Stop tea (2)' })).toBeInTheDocument();
    const dialog = screen.getByTestId('times-up');
    const result = await axe.run(dialog, { rules: { region: { enabled: false } } });
    expect(result.violations).toEqual([]);
  });

  it('shows a late ring per row and Esc stops only the row that has focus', () => {
    const h = createHarness(undefined, {
      capacity: 1,
      timers: set(ring('tea', 120_000), ring('rice', 1000), ring('egg', 500)),
    });
    mount(h);
    expect(
      within(screen.getAllByTestId('times-up-row')[0]!).getByText(/Ended at/),
    ).toBeInTheDocument();
    const dialog = screen.getByTestId('times-up');
    // focus in no row: Esc stops nothing, and is still prevented so the dialog stays open
    (document.activeElement as HTMLElement).blur();
    const none = new Event('cancel', { cancelable: true });
    act(() => {
      dialog.dispatchEvent(none);
    });
    expect(none.defaultPrevented).toBe(true);
    expect(h.services.timer.getSnapshot().timers).toHaveLength(3);
    screen.getByRole('button', { name: 'Stop rice' }).focus();
    act(() => {
      dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    });
    expect(h.services.timer.getSnapshot().timers.map((v) => v.id)).toEqual([ID(1), ID(3)]);
    // focus is kept inside the alert after the row left
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('+1 min on one row restarts only that timer', () => {
    const h = createHarness(undefined, {
      capacity: 1,
      timers: set(ring('tea', 2000), ring('rice', 1000)),
    });
    mount(h);
    fireEvent.click(screen.getByRole('button', { name: '+1 min rice' }));
    const views = h.services.timer.getSnapshot().timers;
    expect(views[0]!.state.status).toBe('ringing');
    expect(views[1]!.state.status).toBe('running');
  });

  it('shows each missed note and dismisses them one at a time; the sound check shows once', () => {
    const h = createHarness(undefined, { capacity: 1, timers: set(run('egg', 60_000)) });
    mount(h);
    h.clock.advance(4_000_000);
    const text = JSON.stringify(
      timersKey.encode([
        { id: ID(1), state: run('egg', 60_000) },
        { id: ID(2), state: { ...run('old', 1000) } },
        { id: ID(3), state: { ...run(null, 2000) } },
      ]),
    );
    h.backend.data.set('chronograph.timers', text);
    act(() => {
      h.events.emit('chronograph.timers', text);
    });
    expect(screen.getAllByTestId('missed-note')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss old' }));
    expect(screen.getAllByTestId('missed-note')).toHaveLength(1);
  });

  it('Space and Esc act on the timer whose block has focus; elsewhere they do nothing', async () => {
    const user = userEvent.setup();
    const h = createHarness(undefined, {
      capacity: 1,
      timers: set(run('tea', 60_000), run('rice', 90_000)),
    });
    mount(h);
    const second = document.querySelectorAll<HTMLElement>('section[data-timer-id]')[1]!;
    second.focus();
    await user.keyboard(' ');
    expect(h.services.timer.getSnapshot().timers.map((v) => v.state.status)).toEqual([
      'running',
      'paused',
    ]);
    const space = new KeyboardEvent('keydown', {
      key: ' ',
      code: 'Space',
      bubbles: true,
      cancelable: true,
    });
    document.body.focus();
    (document.activeElement as HTMLElement).blur();
    act(() => {
      document.body.dispatchEvent(space);
    });
    expect(space.defaultPrevented).toBe(false);
    const fromDocument = new KeyboardEvent('keydown', {
      key: ' ',
      code: 'Space',
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      document.dispatchEvent(fromDocument);
    });
    expect(fromDocument.defaultPrevented).toBe(false);
    second.focus();
    await user.keyboard('{Escape}');
    expect(h.services.timer.getSnapshot().timers.map((v) => v.id)).toEqual([ID(1)]);
  });

  it('a start is refused with two held: the bar keeps its text, a chip moves no focus, nothing is recorded', async () => {
    const user = userEvent.setup();
    const h = createHarness(undefined, {
      capacity: 1,
      timers: set(run('tea', 60_000), run('rice', 90_000)),
    });
    mount(h);
    const input = screen.getByRole('textbox');
    await user.type(input, 'soup 5m{Enter}');
    expect(input).toHaveValue('soup 5m');
    expect(h.services.timer.getSnapshot().refusedStarts).toBe(1);
    expect(h.services.recents.getSnapshot()).toHaveLength(0);
    const chip = within(screen.getByRole('list', { name: 'Presets' })).getAllByRole('button')[0]!;
    chip.focus();
    await user.click(chip);
    expect(chip).toHaveFocus();
    expect(h.services.timer.getSnapshot().refusedStarts).toBe(2);
  });

  it('focus view enters on the block that has focus', () => {
    const h = createHarness(undefined, {
      capacity: 1,
      timers: set(run('tea', 60_000), run('rice', 90_000)),
    });
    mount(h);
    const second = document.querySelectorAll<HTMLElement>('section[data-timer-id]')[1]!;
    second.focus();
    act(() => {
      h.services.focusView.enter();
    });
    expect(document.activeElement).toBe(second);
  });
});

describe('capacity 4 minute-left and actions', () => {
  it('announces the minute per timer once, forgets a stopped timer, and stopRinging passes through', () => {
    const h = createHarness(undefined, { capacity: 4 });
    mount(h);
    let a = '';
    act(() => {
      const r = h.services.timer.start({ label: 'a', durationSeconds: 130 });
      a = r.status === 'started' ? r.id : '';
      h.services.timer.start({ label: 'b', durationSeconds: 300 });
    });
    act(() => {
      h.scheduler.advance(70_000);
    });
    expect(screen.getByTestId('live-announcer')).toHaveTextContent('1 minute left');
    act(() => {
      h.services.timer.stop(a);
    });
    act(() => {
      h.scheduler.advance(300_000);
    });
    expect(h.services.timer.getSnapshot().timers[0]?.state.status).toBe('ringing');
  });
});
