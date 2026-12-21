import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ActiveTimerState } from '../../domain/timerMachine';
import type { TimerSet } from '../../domain/timerSet';
import { MEDIA } from '../../theme/breakpoints';
import { timersKey } from '../../storage/keys';
import { createHarness, type Harness } from '../../test/fakes/services';
import type { TimerView } from '../../timer/timerController';
import { CountdownBlock } from './CountdownBlock';
import { buildTitle } from './useDocumentTitle';

const ID = (n: number): string => `30000000-0000-4000-8000-00000000000${n}`;
const TEA = { label: 'tea', durationSeconds: 240 };
const TEA2 = { label: 'tea', durationSeconds: 300 };
const RICE = { label: 'rice', durationSeconds: 600 };
const EGG = { label: 'egg', durationSeconds: 900 };
const NOW = 1_000_000;
let h: Harness;

function mount(options: { timers?: TimerSet } = {}) {
  h = createHarness(undefined, { capacity: 4, ...options });
  return render(
    <h.Wrapper>
      <CountdownBlock />
    </h.Wrapper>,
  );
}
const start = (...specs: (typeof TEA)[]) => {
  act(() => {
    for (const spec of specs) h.services.timer.start(spec);
  });
};
const sections = () => [...document.querySelectorAll<HTMLElement>('section[data-timer-id]')];

beforeEach(() => {
  document.title = 'Chronograph';
});

describe('one timer (parity)', () => {
  it('has h1#timer-label, the plain control names and no #timers-heading', () => {
    mount();
    start(TEA);
    expect(screen.getByRole('heading', { level: 1, name: 'tea' })).toHaveAttribute(
      'id',
      'timer-label',
    );
    expect(document.getElementById('timers-heading')).toBeNull();
    for (const name of ['Pause', 'Reset', 'Stop', '\u22121 min', '+1 min']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('progressbar', { name: 'Elapsed' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Adjust time' })).toBeInTheDocument();
    expect(document.querySelector('.grid, [data-count]')).toHaveAttribute('data-count', '1');
  });
});

describe('several timers', () => {
  it('names the group, uses h2 tiles with unique ids and names every repeated control', () => {
    mount();
    start(TEA, TEA2, RICE);
    const heading = screen.getByRole('heading', { level: 1, name: '3 timers' });
    expect(heading).toHaveAttribute('id', 'timers-heading');
    expect(heading).toHaveAttribute('tabindex', '-1');
    expect(document.querySelectorAll('h1')).toHaveLength(1);
    const h2s = [...document.querySelectorAll('h2')];
    expect(h2s.map((el) => el.id)).toEqual(['timer-label', 'timer-label-2', 'timer-label-3']);
    expect(h2s.map((el) => el.textContent)).toEqual(['tea', 'tea (2)', 'rice']);
    expect(document.querySelector('[data-count]')).toHaveAttribute('data-count', '3');
    expect(screen.getByRole('button', { name: 'Pause tea' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop tea (2)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset rice' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+1 min rice' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear label tea (2)' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Elapsed, tea' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Adjust time, rice' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'tea (2)' })).toBeInTheDocument();
  });

  it('names Resume for a paused tile and the Remaining bar', () => {
    mount();
    start(TEA, RICE);
    act(() => {
      h.services.settings.update({ progressDirection: 'drain' });
      h.services.timer.pause(h.services.timer.getSnapshot().timers[1]!.id);
    });
    expect(screen.getByRole('button', { name: 'Resume rice' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Remaining, tea' })).toBeInTheDocument();
  });

  it('Reset keeps the tile in place', async () => {
    const user = userEvent.setup();
    mount();
    start(TEA, RICE, EGG);
    const order = () => sections().map((s) => s.dataset['timerId']);
    const before = order();
    await user.click(screen.getByRole('button', { name: 'Reset rice' }));
    expect(order()).toEqual(before);
    expect(h.services.timer.getSnapshot().timers[1]?.state.status).toBe('paused');
  });

  it('Stop removes only its tile; focus goes to heading (2+ left), the section (1), the idle block (0)', async () => {
    const user = userEvent.setup();
    mount();
    start(TEA, RICE, EGG);
    const [teaId, riceId, eggId] = sections().map((s) => s.dataset['timerId']);
    await user.click(screen.getByRole('button', { name: 'Stop rice' }));
    expect(sections().map((s) => s.dataset['timerId'])).toEqual([teaId, eggId]);
    expect(screen.getByRole('heading', { level: 1, name: '2 timers' })).toHaveFocus();
    expect(riceId).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Stop tea' }));
    expect(sections()).toHaveLength(1);
    expect(sections()[0]).toHaveFocus();
    expect(document.getElementById('timers-heading')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(sections()).toHaveLength(0);
    expect(screen.getByRole('region', { name: 'Ready' })).toHaveFocus();
  });

  it('in focus view keeps Pause, Reset and Stop; drops Clear label and Adjust', () => {
    mount();
    start(TEA, RICE);
    act(() => {
      h.services.focusView.enter();
    });
    for (const name of ['Pause tea', 'Reset tea', 'Stop tea', 'Stop rice']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: /Clear label/ })).toBeNull();
    expect(screen.queryByRole('group', { name: /Adjust time/ })).toBeNull();
    expect(document.getElementById('timers-heading')).not.toBeNull();
  });

  it('shows one sound check notice after the grid while any timer runs; Dismiss focuses the heading', async () => {
    const user = userEvent.setup();
    mount();
    h.services.settings.update({ volume: 0 });
    start(TEA, RICE);
    act(() => {
      h.clock.advance(1000);
      h.scheduler.advance(1000);
    });
    const notice = screen.getByTestId('sound-check-notice');
    expect(screen.getAllByTestId('sound-check-notice')).toHaveLength(1);
    const grid = document.querySelector('[data-count]')!;
    expect(grid.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Dismiss sound check' }));
    expect(screen.getByRole('heading', { level: 1, name: '2 timers' })).toHaveFocus();
  });

  it('gives each missed timer its own note, each with its own Dismiss', async () => {
    const user = userEvent.setup();
    const run = (
      label: string | null,
      endsAtMs = NOW + 60_000,
    ): Extract<ActiveTimerState, { status: 'running' }> => ({
      status: 'running',
      timer: { label, durationSeconds: 60 },
      endsAtMs,
      segmentMs: 60_000,
    });
    mount({ timers: [{ id: ID(1), state: run('egg') }] });
    h.clock.advance(4_000_000);
    const text = JSON.stringify(
      timersKey.encode([
        { id: ID(1), state: run('egg') },
        { id: ID(2), state: run('tea', NOW + 1000) },
        { id: ID(3), state: run('rice', NOW + 2000) },
      ]),
    );
    h.backend.data.set('chronograph.timers', text);
    act(() => {
      h.events.emit('chronograph.timers', text);
    });
    const notes = screen.getAllByTestId('missed-note');
    expect(notes).toHaveLength(2);
    expect(within(notes[0]!).getByRole('button', { name: 'Dismiss tea' })).toBeInTheDocument();
    await user.click(within(notes[1]!).getByRole('button', { name: 'Dismiss rice' }));
    expect(screen.getAllByTestId('missed-note')).toHaveLength(1);
    // positive control: a single note keeps the plain name
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByTestId('missed-note')).toBeNull();
  });

  it('titles the page for the lead timer and the rest', () => {
    mount();
    start(TEA, RICE, EGG);
    expect(document.title).toBe('4:00 · tea · +2 more · Chronograph');
    act(() => {
      for (const { id } of h.services.timer.getSnapshot().timers) h.services.timer.pause(id);
    });
    expect(document.title).toBe('Paused · 3 timers');
  });
});

describe('buildTitle', () => {
  const view = (state: ActiveTimerState, remainingMs: number): TimerView =>
    ({ id: ID(1), state, remainingMs, progress: 0 }) as TimerView;
  const running = (label: string | null): ActiveTimerState => ({
    status: 'running',
    timer: { label, durationSeconds: 192 },
    endsAtMs: 1,
    segmentMs: 192_000,
  });
  const ringing: ActiveTimerState = {
    status: 'ringing',
    timer: { label: 'x', durationSeconds: 5 },
    endedAtMs: 1,
  };
  it('covers none, ringing and unlabelled lead timers', () => {
    expect(buildTitle([])).toBeNull();
    expect(buildTitle([view(ringing, 0)])).toBeNull();
    expect(buildTitle([view(running(null), 192_000), view(running('b'), 900_000)])).toBe(
      '3:12 · +1 more · Chronograph',
    );
    expect(buildTitle([view(running(null), 192_000)])).toBe('3:12 · Chronograph');
  });
});

describe('layout CSS (design 3.17.4)', () => {
  const css = readFileSync(join(import.meta.dirname, 'CountdownBlock.module.css'), 'utf8');
  const tokens = readFileSync(join(import.meta.dirname, '../../theme/tokens.css'), 'utf8');

  it('uses only sanctioned media strings next to the data-count rules', () => {
    for (const m of css.matchAll(/@media([^{]*)\{/g)) {
      expect(Object.values(MEDIA)).toContain(m[1]!.trim().replace(/\s+/g, ' '));
    }
    expect(css).toContain(".grid[data-count='4']");
    expect(css).toContain(`@media ${MEDIA.tablet}`);
    expect(css).toContain(`@media ${MEDIA.phone}`);
  });

  it('defines the two tile digit tokens once each, with the design values', () => {
    const count = (re: RegExp) => tokens.match(re)?.length ?? 0;
    expect(count(/--font-size-digits-tile:/g)).toBe(1);
    expect(count(/--font-size-digits-focus-tile:/g)).toBe(1);
    expect(tokens).toContain('--font-size-digits-tile: clamp(2.5rem, 6vw, 5rem);');
    expect(tokens).toContain(
      '--font-size-digits-focus-tile: clamp(2.5rem, min(6vw, 16vh), 11rem);',
    );
  });
});
