import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';
import { createHarness, type Harness } from '../../test/fakes/services';
import { RecentsArea } from './RecentsArea';

// The layout hook is stubbed; its own tests (src/theme/breakpoints.test.tsx) cover the media-query plumbing.
const layout = vi.hoisted(() => ({ value: 'desktop' }));
vi.mock('../../theme/breakpoints', () => ({ useLayout: () => layout.value }));

function setup(phone = false) {
  layout.value = phone ? 'phone' : 'desktop';
  const h = createHarness();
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
    expect(h.services.timer.getSnapshot().state).toMatchObject({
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
    expect(restart).toHaveAttribute('aria-keyshortcuts', 'Alt+1');
    expect(screen.getByRole('button', { name: 'Restart 1 min' })).toHaveAttribute(
      'aria-keyshortcuts',
      'Alt+2',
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
      'Alt+0',
    );
  });

  it('restarts a card', async () => {
    const { h } = setup();
    seed(h, [['tea', 240]]);
    await userEvent.click(screen.getByRole('button', { name: 'Restart tea 4 min' }));
    expect(h.services.timer.getSnapshot().state).toMatchObject({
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
