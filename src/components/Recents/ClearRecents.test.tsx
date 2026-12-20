import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createHarness } from '../../test/fakes/services';
import { RecentsArea } from './RecentsArea';

const layout = vi.hoisted(() => ({ value: 'desktop' }));
vi.mock('../../theme/breakpoints', () => ({ useLayout: () => layout.value }));

// jsdom lacks showModal/close; this polyfill lives in the test only (as the RenameDialog tests).
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const TAKEN = { appleTouch: false, mobile: false, audioSession: false, altDigitsTaken: true };
const TEXT =
  "This removes every recent timer that isn't pinned, in all open Chronograph tabs. Pinned timers, presets and a running timer stay. You can't undo this.";

function setup(specs: [string | null, number][], pinCount = 0, phone = false) {
  layout.value = phone ? 'phone' : 'desktop';
  const h = createHarness(undefined, { device: TAKEN });
  act(() => {
    // Each add goes to the front, so add in reverse to leave specs[0] as the first card.
    for (const [label, durationSeconds] of [...specs].reverse())
      h.services.recents.add({ label, durationSeconds });
    for (const card of h.services.recents.getSnapshot().slice(0, pinCount))
      h.services.recents.pin(card.id);
  });
  render(
    <h.Wrapper>
      <main>
        <h1 id="timer-label">Ready</h1>
        <RecentsArea />
      </main>
    </h.Wrapper>,
  );
  return h;
}

const clearButton = () => screen.queryByRole('button', { name: 'Clear recent timers' });
const heading = () => document.getElementById('recents-heading');
const announced = () => screen.getByTestId('live-announcer').textContent;
const dialog = () => screen.getByRole('alertdialog', { name: 'Clear recent timers?' });

async function openDialog() {
  await userEvent.click(clearButton() as HTMLElement);
}

describe('Clear button', () => {
  it('sits between the heading and the list, outside the h2, with the right name and attributes', () => {
    setup([['tea', 240]]);
    const button = clearButton() as HTMLElement;
    expect(button).toHaveTextContent('Clear recent timers');
    expect(button.firstChild?.textContent).toBe('Clear ');
    expect(button).toHaveAttribute('title', 'Clear recent timers');
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(heading()?.contains(button)).toBe(false);
    const list = screen
      .getAllByRole('list')
      .find((l) => l.tagName === 'OL' && !l.hasAttribute('aria-label')) as HTMLElement;
    expect(heading()?.compareDocumentPosition(button)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(button.compareDocumentPosition(list)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('is absent when empty and with pins only, present with 10 pins and hidden recents', () => {
    setup([]);
    expect(clearButton()).toBeNull();
    cleanup();
    setup([['tea', 240]], 1);
    expect(clearButton()).toBeNull();
    cleanup();
    const h = createHarness(undefined, { device: TAKEN });
    act(() => {
      for (let i = 1; i <= 10; i++)
        h.services.recents.add({ label: `p${i}`, durationSeconds: i * 60 });
      for (const card of h.services.recents.getSnapshot()) h.services.recents.pin(card.id);
      h.services.recents.add({ label: 'hidden', durationSeconds: 5 });
    });
    render(
      <h.Wrapper>
        <main>
          <RecentsArea />
        </main>
      </h.Wrapper>,
    );
    expect(screen.getAllByTestId('recent-card')).toHaveLength(10);
    expect(clearButton()).not.toBeNull();
  });
});

describe('Clear confirmation', () => {
  it('opens an alertdialog with the exact text, buttons in order and focus on Cancel', async () => {
    setup([['tea', 240]]);
    await openDialog();
    const d = dialog();
    expect(d).toHaveAttribute('open');
    expect(d).toHaveAccessibleDescription(TEXT);
    expect(
      within(d)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Clear', 'Cancel']);
    expect(within(d).getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('Cancel and Esc remove nothing, announce nothing and return focus to the Clear button', async () => {
    const h = setup([['tea', 240]]);
    const remove = vi.spyOn(h.services.recents, 'clear');
    await openDialog();
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(clearButton()).toHaveFocus();
    await openDialog();
    fireEvent(dialog(), new Event('cancel', { cancelable: true }));
    act(() => (dialog() as HTMLDialogElement).close());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(clearButton()).toHaveFocus();
    expect(remove).not.toHaveBeenCalled();
    expect(announced()).toBe('');
    expect(screen.getAllByTestId('recent-card')).toHaveLength(1);
  });

  it('Clear with a pin leaves the pin, drops the button, focuses the heading and announces once', async () => {
    const h = setup(
      [
        ['tea', 240],
        ['rice', 900],
      ],
      1,
    );
    await openDialog();
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Clear' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getAllByTestId('recent-card')).toHaveLength(1);
    expect(clearButton()).toBeNull();
    expect(heading()).toHaveFocus();
    expect(announced()).toBe('Recent timers cleared');
    expect(h.backend.data.has('chronograph.recents')).toBe(false);
  });

  it('Clear without pins shows the hint and focuses its heading', async () => {
    setup([['tea', 240]]);
    await openDialog();
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Clear' }));
    expect(screen.getByText('Your last 10 timers will appear here')).toBeInTheDocument();
    expect(heading()).toHaveFocus();
  });

  it('Clear with 10 pins and hidden recents keeps every card and still focuses the heading', async () => {
    const h = createHarness(undefined, { device: TAKEN });
    act(() => {
      for (let i = 1; i <= 10; i++)
        h.services.recents.add({ label: `p${i}`, durationSeconds: i * 60 });
      for (const card of h.services.recents.getSnapshot()) h.services.recents.pin(card.id);
      h.services.recents.add({ label: 'hidden', durationSeconds: 5 });
    });
    layout.value = 'desktop';
    render(
      <h.Wrapper>
        <main>
          <RecentsArea />
        </main>
      </h.Wrapper>,
    );
    await openDialog();
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Clear' }));
    expect(screen.getAllByTestId('recent-card')).toHaveLength(10);
    expect(clearButton()).toBeNull();
    expect(heading()).toHaveFocus();
  });

  it('closes without an announcement when another tab clears while the dialog is open', async () => {
    const h = setup([['tea', 240]], 0);
    await openDialog();
    act(() => {
      h.backend.removeItem('chronograph.recents');
      h.events.emit('chronograph.recents', null);
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(heading()).toHaveFocus();
    expect(announced()).toBe('');
  });

  it('is axe-clean with the dialog open', async () => {
    setup([['tea', 240]]);
    await openDialog();
    const results = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});

describe('Clear on a phone', () => {
  it('is the first thing in the sheet panel, hidden while the sheet is closed', async () => {
    setup(
      [
        ['tea', 240],
        ['rice', 900],
      ],
      1,
      true,
    );
    expect(clearButton()).toBeNull();
    const handle = screen.getByRole('button', { name: /^Recent \(2\)/ });
    const hiddenButton = document.getElementById('clear-recents') as HTMLElement;
    const panel = hiddenButton.closest('[hidden]') as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.querySelector('ol')?.compareDocumentPosition(hiddenButton)).toBe(
      Node.DOCUMENT_POSITION_PRECEDING,
    );
    await userEvent.click(handle);
    expect(clearButton()).not.toBeNull();
    await openDialog();
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Clear' }));
    expect(screen.getByRole('button', { name: /^Recent \(1\)/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(heading()).toHaveFocus();
    expect(clearButton()).toBeNull();
  });

  it('without pins the sheet gives way to the empty state and the heading takes focus', async () => {
    setup([['tea', 240]], 0, true);
    await userEvent.click(screen.getByRole('button', { name: /^Recent \(1\)/ }));
    await openDialog();
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Clear' }));
    expect(screen.getByText('Your last 10 timers will appear here')).toBeInTheDocument();
    expect(heading()).toHaveFocus();
  });
});
