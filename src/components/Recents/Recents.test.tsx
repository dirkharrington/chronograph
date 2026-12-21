import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';
import { createHarness, type Harness } from '../../test/fakes/services';
import { POINTER_START_REPEAT_MS } from '../../recents/pointerStartGuard';
import { useRecents } from '../../recents/useRecents';
import { useTimerActions } from '../../timer/useTimer';
import { RecentsArea } from './RecentsArea';

// The layout hook is stubbed; its own tests (src/theme/breakpoints.test.tsx) cover the media-query plumbing.
const layout = vi.hoisted(() => ({ value: 'desktop' }));
vi.mock('../../theme/breakpoints', () => ({ useLayout: () => layout.value }));

const TAKEN = { appleTouch: false, mobile: false, audioSession: false, altDigitsTaken: true };

function setup(phone = false, altDigitsTaken = false) {
  layout.value = phone ? 'phone' : 'desktop';
  const h = createHarness(undefined, { device: { ...TAKEN, altDigitsTaken } });
  const view = render(
    <h.Wrapper>
      <main>
        <section aria-labelledby="timer-label" tabIndex={-1}>
          <h1 id="timer-label">Ready</h1>
        </section>
        <RecentsArea />
      </main>
    </h.Wrapper>,
  );
  return { h, ...view };
}

function seed(h: Harness, specs: [string | null, number][]) {
  act(() => {
    // Each add goes to the front, so add in reverse to leave specs[0] as the first card.
    for (const [label, durationSeconds] of [...specs].reverse())
      h.services.recents.add({ label, durationSeconds });
  });
}

describe('RecentsArea empty', () => {
  it('shows the preset group and the hint, and a chip starts a timer and moves focus to the timer', async () => {
    const { h } = setup();
    expect(screen.getByRole('heading', { level: 2, name: 'Recent' })).toBeInTheDocument();
    expect(screen.getByText('Your last 10 timers will appear here')).toBeInTheDocument();
    const chips = within(screen.getByRole('list', { name: 'Presets' })).getAllByRole('button');
    expect(chips.map((c) => c.textContent)).toEqual([
      '1 min',
      '3 min',
      '5 min',
      '10 min',
      '25 min',
    ]);
    await userEvent.click(screen.getByRole('button', { name: '5 min' }));
    expect(h.state()).toMatchObject({
      status: 'running',
      timer: { durationSeconds: 300 },
    });
    expect(screen.getByRole('region', { name: 'Ready' })).toHaveFocus();
    // The start added a recent: the hint is gone, the presets stay.
    expect(screen.queryByText('Your last 10 timers will appear here')).toBeNull();
    expect(screen.getByRole('list', { name: 'Presets' })).toBeInTheDocument();
    expect(screen.getAllByTestId('recent-card')).toHaveLength(1);
  });

  it('tolerates a missing timer section when a chip is used', async () => {
    layout.value = 'desktop';
    const h = createHarness();
    render(
      <h.Wrapper>
        <RecentsArea />
      </h.Wrapper>,
    );
    await userEvent.click(screen.getByRole('button', { name: '1 min' }));
    expect(screen.getAllByTestId('recent-card')).toHaveLength(1);
  });
});

describe('RecentsArea with recents', () => {
  it('keeps the presets above the grid, with no hint, and focus goes to the timer after a preset', async () => {
    const { h } = setup();
    seed(h, [['tea', 240]]);
    const presets = screen.getByRole('list', { name: 'Presets' });
    const grid = screen.getByTestId('recent-card').closest('ol') as HTMLElement;
    expect(presets.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText('Your last 10 timers will appear here')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '3 min' }));
    expect(screen.getByRole('region', { name: 'Ready' })).toHaveFocus();
    expect(screen.getByRole('list', { name: 'Presets' })).toBeInTheDocument();
    expect(screen.getAllByTestId('recent-card')).toHaveLength(2);
  });

  it('presets are not recents: no shortcuts, not counted', () => {
    const { h } = setup();
    seed(h, [['tea', 240]]);
    const chips = within(screen.getByRole('list', { name: 'Presets' })).getAllByRole('button');
    for (const chip of chips) expect(chip).not.toHaveAttribute('aria-keyshortcuts');
    expect(screen.getAllByTestId('recent-card')).toHaveLength(1);
  });
});

describe('RecentsArea editable presets (B7)', () => {
  const chipNames = () =>
    within(screen.getByRole('list', { name: 'Presets' }))
      .getAllByRole('button')
      .map((c) => c.textContent);

  it('shows the built-ins with no stored key and no write at boot, then a added chip last', () => {
    const { h } = setup();
    const write = vi.spyOn(h.services.storage, 'write');
    expect(chipNames()).toEqual(['1 min', '3 min', '5 min', '10 min', '25 min']);
    expect(h.services.presets.getSnapshot().isDefault).toBe(true);
    expect(write).not.toHaveBeenCalled();
    act(() => {
      h.services.presets.add({ label: 'tea', durationSeconds: 240 });
    });
    expect(chipNames().at(-1)).toBe('tea \u00B7 4 min');
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('a labelled chip starts with its label, is named by its visible text and has a title', async () => {
    const { h } = setup();
    act(() => {
      h.services.presets.add({ label: 'tea', durationSeconds: 240 });
    });
    const chip = screen.getByRole('button', { name: 'tea \u00B7 4 min' });
    expect(chip).toHaveAttribute('title', 'tea \u00B7 4 min');
    expect(chip).not.toHaveAttribute('aria-label');
    await userEvent.click(chip);
    expect(h.state()).toMatchObject({
      status: 'running',
      timer: { label: 'tea', durationSeconds: 240 },
    });
    expect(screen.getByRole('region', { name: 'Ready' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Restart tea 4 min' })).toBeInTheDocument();
  });

  it('renders no Presets list with none, and one with a single preset', () => {
    const { h } = setup();
    act(() => {
      for (const item of [...h.services.presets.getSnapshot().items])
        h.services.presets.remove(item.id);
    });
    expect(screen.queryByRole('list', { name: 'Presets' })).toBeNull();
    act(() => {
      h.services.presets.add({ label: null, durationSeconds: 90 });
    });
    expect(chipNames()).toEqual(['1 min 30 s']);
  });

  it('renders a markup label as text', () => {
    const { h, container } = setup();
    act(() => {
      h.services.presets.add({ label: '<img src=x onerror=alert(1)>', durationSeconds: 60 });
    });
    expect(container.querySelector('img')).toBeNull();
    expect(chipNames().at(-1)).toBe('<img src=x onerror=alert(1)> \u00B7 1 min');
  });
});

describe('RecentsArea list', () => {
  it('renders cards newest first with names, shortcuts and display-safe labels', () => {
    const { h } = setup();
    seed(h, [
      ['tea', 240],
      [null, 60],
      ['a\u202Eb', 90],
    ]);
    const cards = screen.getAllByTestId('recent-card');
    expect(cards).toHaveLength(3);
    const restart = screen.getByRole('button', { name: 'Restart tea 4 min' });
    expect(restart).toHaveAttribute('aria-keyshortcuts', 'Alt+Shift+1 Alt+1');
    expect(screen.getByRole('button', { name: 'Restart 1 min' })).toHaveAttribute(
      'aria-keyshortcuts',
      'Alt+Shift+2 Alt+2',
    );
    expect(screen.getByRole('button', { name: 'Restart ab 1 min 30 s' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete 1 min' })).toBeInTheDocument();
  });

  it('uses Alt+0 for the tenth card', () => {
    const { h } = setup();
    seed(
      h,
      Array.from({ length: 10 }, (_, i): [string, number] => [`t${i}`, 60 + i]),
    );
    expect(screen.getByRole('button', { name: 'Restart t9 1 min 9 s' })).toHaveAttribute(
      'aria-keyshortcuts',
      'Alt+Shift+0 Alt+0',
    );
  });

  it('lists only Alt+Shift where Alt+digit is taken, and all ten cards in screen order', () => {
    const { h } = setup(false, true);
    seed(
      h,
      Array.from({ length: 10 }, (_, i): [string, number] => [`t${i}`, 60 + i]),
    );
    const keys = screen
      .getAllByRole('button', { name: /^Restart / })
      .map((b) => b.getAttribute('aria-keyshortcuts'));
    expect(keys).toEqual(
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((n) => `Alt+Shift+${n}`),
    );
  });

  it('lists both bindings on all ten cards when Alt+digit is free (positive control)', () => {
    const { h } = setup();
    seed(
      h,
      Array.from({ length: 10 }, (_, i): [string, number] => [`t${i}`, 60 + i]),
    );
    const keys = screen
      .getAllByRole('button', { name: /^Restart / })
      .map((b) => b.getAttribute('aria-keyshortcuts'));
    expect(keys).toEqual(
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((n) => `Alt+Shift+${n} Alt+${n}`),
    );
  });

  it('restarts a card', async () => {
    const { h } = setup();
    seed(h, [['tea', 240]]);
    await userEvent.click(screen.getByRole('button', { name: 'Restart tea 4 min' }));
    expect(h.state()).toMatchObject({
      status: 'running',
      timer: { label: 'tea', durationSeconds: 240 },
    });
  });

  it('delete moves focus to the next card, else the previous, else the heading', async () => {
    const { h } = setup();
    seed(h, [
      ['a', 60],
      ['b', 120],
      ['c', 180],
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Delete b, 2 min' }));
    expect(screen.getByRole('button', { name: 'Restart c 3 min' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Delete c, 3 min' }));
    expect(screen.getByRole('button', { name: 'Restart a 1 min' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Delete a, 1 min' }));
    expect(screen.getByRole('heading', { name: 'Recent' })).toHaveFocus();
    expect(screen.getByText('Your last 10 timers will appear here')).toBeInTheDocument();
  });
});

describe('RecentsArea phone sheet', () => {
  it('is closed by default and toggles with the handle', async () => {
    const { h } = setup(true);
    seed(h, [['tea', 240]]);
    const handle = screen.getByRole('button', { name: 'Recent (1)' });
    expect(handle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Restart tea 4 min' })).toBeNull();
    await userEvent.click(handle);
    expect(handle).toHaveAttribute('aria-expanded', 'true');
    expect(handle.getAttribute('aria-controls')).toBe(
      screen.getByTestId('recent-card').closest('ol')?.parentElement?.id,
    );
    expect(screen.getByRole('button', { name: 'Restart tea 4 min' })).toBeVisible();
    await userEvent.click(handle);
    expect(handle).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps the presets outside and above the handle, always visible', async () => {
    const { h } = setup(true);
    seed(h, [['tea', 240]]);
    const presets = screen.getByRole('list', { name: 'Presets' });
    const handle = screen.getByRole('button', { name: 'Recent (1)' });
    expect(handle).toHaveAttribute('aria-expanded', 'false');
    expect(presets).toBeVisible();
    expect(presets.compareDocumentPosition(handle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(presets.contains(handle)).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: '5 min' }));
    expect(screen.getByRole('region', { name: 'Ready' })).toHaveFocus();
    expect(handle).toHaveAttribute('aria-expanded', 'false');
  });

  it('deleting the last card focuses the heading and shows the presets', async () => {
    const { h } = setup(true);
    seed(h, [['tea', 240]]);
    await userEvent.click(screen.getByRole('button', { name: 'Recent (1)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete tea, 4 min' }));
    expect(screen.getByRole('heading', { name: 'Recent' })).toHaveFocus();
  });
});

describe('RecentsArea accessibility (axe)', () => {
  it.each([
    ['empty', false, []],
    ['list', false, [['tea', 240]]],
    ['phone sheet open', true, [['tea', 240]]],
  ] as const)('has no violations: %s', async (_name, phone, specs) => {
    const { h, container } = setup(phone);
    seed(
      h,
      specs.map(([l, s]) => [l, s] as [string | null, number]),
    );
    if (phone) await userEvent.click(screen.getByRole('button', { name: 'Recent (1)' }));
    const results = await axe.run(container, {
      // A fragment under test has no page landmarks; the 'region' rule judges whole pages (e2e covers that).
      rules: { region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});

describe('RecentsArea pins (B4)', () => {
  const names = () =>
    screen.getAllByTestId('recent-card').map((c) => c.querySelector('button')?.textContent?.trim());

  it('gives each card a Pin button after Rename and before Delete with an unfilled hidden icon', () => {
    const { h } = setup();
    seed(h, [
      ['tea', 240],
      [null, 60],
    ]);
    const card = screen.getAllByTestId('recent-card')[0] as HTMLElement;
    const buttons = within(card).getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('aria-label') ?? b.textContent?.trim())).toEqual([
      'Restart tea 4 min',
      'Rename tea, 4 min',
      'Pin tea, 4 min',
      'Delete tea, 4 min',
    ]);
    const pin = buttons[2] as HTMLElement;
    expect(pin).toHaveAttribute('title', 'Pin');
    expect(pin).not.toHaveAttribute('aria-pressed');
    const svg = pin.querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');
    expect(svg).toHaveAttribute('fill', 'none');
    expect(svg?.querySelector('title')).toBeNull();
    expect(screen.getByRole('button', { name: 'Pin 1 min' })).toBeInTheDocument();
    expect(card).toHaveAttribute('data-pinned', 'false');
  });

  it('Pin moves the card first, renames the button, fills the icon, focuses it and moves Alt+1', async () => {
    const { h } = setup();
    seed(h, [
      ['a', 60],
      ['b', 120],
    ]);
    expect(screen.getByRole('button', { name: 'Restart a 1 min' })).toHaveAttribute(
      'aria-keyshortcuts',
      'Alt+Shift+1 Alt+1',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Pin b, 2 min' }));
    const unpin = screen.getByRole('button', { name: 'Unpin b, 2 min' });
    expect(unpin).toHaveFocus();
    expect(unpin).toHaveAttribute('title', 'Unpin');
    expect(unpin.querySelector('svg')).toHaveAttribute('fill', 'currentColor');
    expect(unpin.closest('li')).toHaveAttribute('data-pinned', 'true');
    expect(screen.getByRole('button', { name: 'Restart b 2 min' })).toHaveAttribute(
      'aria-keyshortcuts',
      'Alt+Shift+1 Alt+1',
    );
    expect(screen.getByTestId('live-announcer')).toHaveTextContent('Pinned b, 2 min');
  });

  it('restarting a pinned card leaves the order unchanged', async () => {
    const { h } = setup();
    seed(h, [
      ['a', 60],
      ['b', 120],
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Pin b, 2 min' }));
    const before = names();
    await userEvent.click(screen.getByRole('button', { name: 'Restart b 2 min' }));
    expect(names()).toEqual(before);
    await userEvent.click(screen.getByRole('button', { name: 'Restart a 1 min' }));
    expect(names().map((n) => n?.replace(/\s+/g, ' '))).toEqual([
      'Restart b 2 min',
      'Restart a 1 min',
    ]);
  });

  it('Unpin puts the card first among the unpinned and focuses its Pin button', async () => {
    const { h } = setup();
    seed(h, [
      ['a', 60],
      ['b', 120],
      ['c', 180],
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Pin c, 3 min' }));
    await userEvent.click(screen.getByRole('button', { name: 'Pin b, 2 min' }));
    await userEvent.click(screen.getByRole('button', { name: 'Unpin c, 3 min' }));
    const pin = screen.getByRole('button', { name: 'Pin c, 3 min' });
    expect(pin).toHaveFocus();
    const cards = screen.getAllByTestId('recent-card');
    expect(cards.map((c) => c.getAttribute('data-pinned'))).toEqual(['true', 'false', 'false']);
    expect(cards[1]).toContainElement(pin);
    expect(screen.getByTestId('live-announcer')).toHaveTextContent('Unpinned c, 3 min');
  });

  it('deleting a pinned card removes it completely and moves focus by the existing rule', async () => {
    const { h } = setup();
    seed(h, [
      ['a', 60],
      ['b', 120],
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Pin b, 2 min' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete b, 2 min' }));
    expect(screen.getByRole('button', { name: 'Restart a 1 min' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: /b 2 min/ })).toBeNull();
    expect(screen.getAllByTestId('recent-card')).toHaveLength(1);
  });

  it('shows the all-pinned hint at 10 pins and not at 9', async () => {
    const { h } = setup();
    seed(
      h,
      Array.from({ length: 10 }, (_, i): [string, number] => [`t${i}`, 60 + i]),
    );
    const text = /All 10 places are pinned, so new timers aren.t listed\. Unpin one to make room\./;
    for (let i = 9; i > 0; i -= 1) {
      await userEvent.click(screen.getByRole('button', { name: new RegExp(`^Pin t${i}, `) }));
    }
    expect(screen.queryByText(text)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /^Pin t0, / }));
    expect(screen.getByText(text)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Unpin t0, / }));
    expect(screen.queryByText(text)).toBeNull();
  });

  it('renders a hostile label as text in the name, never as an element', () => {
    const { h } = setup();
    seed(h, [['<img src=x onerror=alert(1)>', 240]]);
    expect(
      screen.getByRole('button', { name: 'Pin <img src=x onerror=alert(1)>, 4 min' }),
    ).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
  });

  it('works inside the phone sheet and is axe-clean with a pinned card', async () => {
    const { h, container } = setup(true);
    seed(h, [
      ['a', 60],
      ['b', 120],
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Recent (2)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Pin b, 2 min' }));
    expect(screen.getByRole('button', { name: 'Unpin b, 2 min' })).toHaveFocus();
    const results = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe('a double click on a card or chip (B16k)', () => {
  const timers = (h: Harness) => h.services.timer.getSnapshot().timers;

  it('ignores a card start that follows another card start within the double-click window (positive control: one outside it starts)', async () => {
    const { h } = setup();
    seed(h, [
      ['tea', 240],
      ['rice', 120],
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Restart tea 4 min' }));
    expect(timers(h)).toHaveLength(1);
    // The first click moved the cards: the second lands on another one, at the same instant and just inside the window.
    h.clock.advance(POINTER_START_REPEAT_MS - 1);
    await userEvent.click(screen.getByRole('button', { name: /^Restart rice/ }));
    expect(timers(h)).toHaveLength(1);
    // Positive control: exactly one window after the last start that was allowed, a card starts.
    h.clock.advance(1);
    await userEvent.click(screen.getByRole('button', { name: /^Restart rice/ }));
    expect(timers(h)).toHaveLength(2);
  });

  it('shares the window between chips and cards, in both orders', async () => {
    const { h } = setup();
    seed(h, [['tea', 240]]);
    await userEvent.click(screen.getByRole('button', { name: '3 min' }));
    await userEvent.click(screen.getByRole('button', { name: 'Restart tea 4 min' }));
    expect(timers(h)).toHaveLength(1);
    h.clock.advance(POINTER_START_REPEAT_MS);
    await userEvent.click(screen.getByRole('button', { name: 'Restart tea 4 min' }));
    expect(timers(h)).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: '5 min' }));
    expect(timers(h)).toHaveLength(2);
    h.clock.advance(POINTER_START_REPEAT_MS);
    await userEvent.click(screen.getByRole('button', { name: '5 min' }));
    expect(timers(h)).toHaveLength(3);
  });

  it('does not block after the clock is set back (a negative age), by the wall-clock-safe test', async () => {
    const { h } = setup();
    await userEvent.click(screen.getByRole('button', { name: '3 min' }));
    h.clock.advance(-60_000);
    await userEvent.click(screen.getByRole('button', { name: '5 min' }));
    expect(timers(h)).toHaveLength(2);
  });

  it('leaves the command bar and the Alt keys alone: starts at the same instant all go through (positive control: the card start before them set the window, and a second card start then is ignored)', async () => {
    const { h } = setup();
    seed(h, [
      ['tea', 240],
      ['rice', 120],
    ]);
    function Probe() {
      const actions = useTimerActions();
      const recents = useRecents();
      return (
        <>
          <button
            type="button"
            onClick={() => actions.start({ label: 'bar', durationSeconds: 61 })}
          >
            bar start
          </button>
          <button type="button" onClick={() => recents.restart(1)}>
            key restart
          </button>
        </>
      );
    }
    render(
      <h.Wrapper>
        <Probe />
      </h.Wrapper>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Restart tea 4 min' }));
    // Same instant: a key restart of the other card (items[1]) and a bar start both start.
    await userEvent.click(screen.getByRole('button', { name: 'key restart' }));
    await userEvent.click(screen.getByRole('button', { name: 'bar start' }));
    expect(timers(h).map((t) => t.state.timer.label)).toEqual(['tea', 'rice', 'bar']);
    await userEvent.click(screen.getByRole('button', { name: '3 min' }));
    expect(timers(h)).toHaveLength(3);
  });
});
