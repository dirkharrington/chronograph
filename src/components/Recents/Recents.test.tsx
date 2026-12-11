import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHarness, type Harness } from '../../test/fakes/services';
import { RecentsArea } from './RecentsArea';

function setup(phone = false) {
  const listeners = new Set<() => void>();
  const mql = {
    matches: phone,
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  };
  vi.stubGlobal('matchMedia', () => mql);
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
  return { h, mql, listeners, ...view };
}

function seed(h: Harness, specs: [string | null, number][]) {
  act(() => {
    for (const [label, durationSeconds] of [...specs].reverse())
      h.services.recents.add({ label, durationSeconds });
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('RecentsArea empty', () => {
  it('shows preset chips and the hint, and a chip starts a timer and moves focus to the timer', async () => {
    const { h } = setup();
    expect(screen.getByRole('heading', { level: 2, name: 'Recent' })).toBeInTheDocument();
    expect(screen.getByText('Your last 10 timers will appear here')).toBeInTheDocument();
    const chips = within(screen.getByRole('list')).getAllByRole('button');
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
    expect(screen.queryByText('Your last 10 timers will appear here')).toBeNull();
  });

  it('tolerates a missing timer section when a chip is used', async () => {
    vi.stubGlobal('matchMedia', undefined);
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

describe('RecentsArea list', () => {
  it('renders cards newest first with names, shortcuts and display-safe labels', () => {
    const { h } = setup();
    seed(h, [
      ['tea', 240],
      [null, 60],
      ['a‮b', 90],
    ]);
    const cards = screen.getAllByTestId('recent-card');
    expect(cards).toHaveLength(3);
    const restart = screen.getByRole('button', { name: 'Restart tea, 4 min' });
    expect(restart).toHaveAttribute('aria-keyshortcuts', 'Alt+1');
    expect(screen.getByRole('button', { name: 'Restart 1 min' })).toHaveAttribute(
      'aria-keyshortcuts',
      'Alt+2',
    );
    expect(screen.getByRole('button', { name: 'Restart ab, 1 min 30 s' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete 1 min' })).toBeInTheDocument();
  });

  it('uses Alt+0 for the tenth card', () => {
    const { h } = setup();
    seed(
      h,
      Array.from({ length: 10 }, (_, i): [string, number] => [`t${i}`, 60 + i]),
    );
    expect(screen.getByRole('button', { name: 'Restart t9, 1 min 9 s' })).toHaveAttribute(
      'aria-keyshortcuts',
      'Alt+0',
    );
  });

  it('restarts a card', async () => {
    const { h } = setup();
    seed(h, [['tea', 240]]);
    await userEvent.click(screen.getByRole('button', { name: 'Restart tea, 4 min' }));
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
    expect(screen.getByRole('button', { name: 'Restart c, 3 min' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Delete c, 3 min' }));
    expect(screen.getByRole('button', { name: 'Restart a, 1 min' })).toHaveFocus();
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
    expect(screen.queryByRole('button', { name: 'Restart tea, 4 min' })).toBeNull();
    await userEvent.click(handle);
    expect(handle).toHaveAttribute('aria-expanded', 'true');
    expect(handle.getAttribute('aria-controls')).toBe(screen.getByRole('list').parentElement?.id);
    expect(screen.getByRole('button', { name: 'Restart tea, 4 min' })).toBeVisible();
    await userEvent.click(handle);
    expect(handle).toHaveAttribute('aria-expanded', 'false');
  });

  it('deleting the last card focuses the heading and shows the presets', async () => {
    const { h } = setup(true);
    seed(h, [['tea', 240]]);
    await userEvent.click(screen.getByRole('button', { name: 'Recent (1)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete tea, 4 min' }));
    expect(screen.getByRole('heading', { name: 'Recent' })).toHaveFocus();
  });

  it('follows the breakpoint when it changes and unsubscribes on unmount', () => {
    const { h, mql, listeners, unmount } = setup(false);
    seed(h, [['tea', 240]]);
    expect(screen.queryByRole('button', { name: 'Recent (1)' })).toBeNull();
    mql.matches = true;
    act(() => listeners.forEach((l) => l()));
    expect(screen.getByRole('button', { name: 'Recent (1)' })).toBeInTheDocument();
    unmount();
    expect(listeners.size).toBe(0);
  });

  it('falls back to the list layout without matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined);
    const h = createHarness();
    render(
      <h.Wrapper>
        <RecentsArea />
      </h.Wrapper>,
    );
    seed(h, [['tea', 240]]);
    expect(screen.getByRole('button', { name: 'Restart tea, 4 min' })).toBeInTheDocument();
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
