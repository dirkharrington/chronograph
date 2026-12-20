import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createHarness, type Harness } from '../../test/fakes/services';
import { RecentsArea } from './RecentsArea';

vi.mock('../../theme/breakpoints', () => ({ useLayout: () => 'desktop' }));

// jsdom lacks showModal/close; this polyfill lives in the test only (as the SettingsDialog tests).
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

function setup(specs: [string | null, number][]) {
  const h = createHarness(undefined, { device: TAKEN });
  act(() => {
    // Each add goes to the front, so add in reverse to leave specs[0] as the first card.
    for (const [label, durationSeconds] of [...specs].reverse())
      h.services.recents.add({ label, durationSeconds });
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

const dialog = () => screen.getByRole('dialog', { name: 'Rename timer' });
const field = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' });
const hint = () => document.getElementById('rename-hint')?.textContent;
const announced = () => screen.getByTestId('live-announcer').textContent;
const stored = (h: Harness) => h.backend.data.get('chronograph.recents') ?? '';

async function open(name: string) {
  await userEvent.click(screen.getByRole('button', { name }));
}

describe('Rename button', () => {
  it('sits between Restart and Pin, named by the card, with a hidden icon', () => {
    setup([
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
    const rename = buttons[1] as HTMLElement;
    expect(rename).toHaveAttribute('title', 'Rename');
    expect(rename.id).toMatch(/^recent-rename-/);
    const svg = rename.querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');
    expect(svg).toHaveAttribute('fill', 'none');
    expect(svg?.querySelector('title')).toBeNull();
    expect(screen.getByRole('button', { name: 'Rename 1 min' })).toBeInTheDocument();
  });
});

describe('RenameDialog', () => {
  it('opens with the name selected and the time described', async () => {
    setup([['tea', 240]]);
    await open('Rename tea, 4 min');
    expect(dialog()).toHaveAttribute('open');
    expect(field()).toHaveValue('tea');
    expect(field()).toHaveFocus();
    expect([field().selectionStart, field().selectionEnd]).toEqual([0, 3]);
    expect(field()).toHaveAttribute('spellcheck', 'false');
    expect(field()).toHaveAttribute('autocomplete', 'off');
    expect(field()).toHaveAttribute('maxlength', '160');
    const description = field().getAttribute('aria-describedby') ?? '';
    expect(description).toBe('rename-time rename-hint');
    expect(document.getElementById('rename-time')).toHaveTextContent('The time stays 4 min.');
    expect(hint()).toBe('tea · 4 min');
  });

  it('opens an unnamed card with an empty field', async () => {
    setup([[null, 60]]);
    await open('Rename 1 min');
    expect(field()).toHaveValue('');
    expect(hint()).toBe('1 min, no name');
  });

  it('shows the exact hints', async () => {
    setup([
      ['tea', 240],
      ['coffee', 240],
    ]);
    await open('Rename tea, 4 min');
    await userEvent.clear(field());
    await userEvent.type(field(), 'Tea time');
    expect(hint()).toBe('Tea time · 4 min');
    await userEvent.clear(field());
    expect(hint()).toBe('4 min, no name');
    await userEvent.type(field(), 'a'.repeat(41));
    expect(hint()).toBe('Name up to 40 characters');
    await userEvent.clear(field());
    await userEvent.type(field(), 'coffee');
    expect(hint()).toBe('Matches another card, coffee · 4 min. Saving merges them.');
    await userEvent.clear(field());
    fireEvent.change(field(), { target: { value: 'a'.repeat(100) } });
    expect(hint()).toBe("That's too long");
    await userEvent.clear(field());
    await userEvent.type(field(), '5m');
    expect(hint()).toBe('5m · 4 min');
  });

  it('names the matching card by time alone when it has no name', async () => {
    setup([
      ['tea', 240],
      [null, 240],
    ]);
    await open('Rename tea, 4 min');
    await userEvent.clear(field());
    expect(hint()).toBe('Matches another card, 4 min. Saving merges them.');
  });

  it('Enter renames in place, closes, focuses the Rename button and announces', async () => {
    const h = setup([
      ['coffee', 180],
      ['tae', 240],
    ]);
    await open('Rename tae, 4 min');
    await userEvent.clear(field());
    await userEvent.type(field(), 'tea{Enter}');
    expect(screen.queryByRole('dialog')).toBeNull();
    const cards = screen.getAllByTestId('recent-card');
    expect(
      within(cards[1] as HTMLElement).getByRole('button', { name: /Restart/ }),
    ).toHaveTextContent('tea');
    expect(screen.getByRole('button', { name: 'Rename tea, 4 min' })).toHaveFocus();
    expect(announced()).toBe('Renamed to tea, 4 min');
    expect(stored(h)).toContain('"label":"tea"');
  });

  it('merging drops a card and focuses the surviving card', async () => {
    setup([
      ['tae', 240],
      ['tea', 240],
    ]);
    await open('Rename tae, 4 min');
    await userEvent.clear(field());
    await userEvent.type(field(), 'Tea{Enter}');
    expect(screen.getAllByTestId('recent-card')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Rename Tea, 4 min' })).toHaveFocus();
    expect(announced()).toBe('Merged with tea, 4 min');
  });

  it('a name that is too long marks the field invalid, stays open and writes nothing', async () => {
    const h = setup([['tea', 240]]);
    await open('Rename tea, 4 min');
    const before = stored(h);
    await userEvent.clear(field());
    await userEvent.type(field(), 'a'.repeat(41));
    await userEvent.keyboard('{Enter}');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(dialog()).toHaveAttribute('open');
    expect(field()).toHaveFocus();
    expect(stored(h)).toBe(before);
    await userEvent.type(field(), 'b');
    expect(field()).not.toHaveAttribute('aria-invalid');
  });

  it('Cancel and Esc close with no write and focus the same Rename button', async () => {
    const h = setup([['tea', 240]]);
    const before = stored(h);
    await open('Rename tea, 4 min');
    await userEvent.type(field(), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Rename tea, 4 min' })).toHaveFocus();
    await open('Rename tea, 4 min');
    fireEvent(dialog(), new Event('cancel', { cancelable: true }));
    act(() => {
      (dialog() as HTMLDialogElement).close();
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Rename tea, 4 min' })).toHaveFocus();
    expect(announced()).toBe('');
    expect(stored(h)).toBe(before);
  });

  it('saving the same name closes with nothing announced', async () => {
    setup([['tea', 240]]);
    await open('Rename tea, 4 min');
    await userEvent.keyboard('{Enter}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(announced()).toBe('');
    expect(screen.getByRole('button', { name: 'Rename tea, 4 min' })).toHaveFocus();
  });

  it('closes and focuses the heading when another tab deletes the card; keeps typed text on a rename', async () => {
    const h = setup([
      ['tea', 240],
      ['coffee', 180],
    ]);
    await open('Rename tea, 4 min');
    await userEvent.type(field(), 'zz');
    const id = h.services.recents.getSnapshot().find((c) => c.label === 'tea')?.id ?? '';
    act(() => {
      h.services.recents.rename(id, 'tee');
    });
    expect(field()).toHaveValue('teazz');
    act(() => h.services.recents.remove(id));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Recent' })).toHaveFocus();
  });

  it('keeps the dialog modal for shortcuts: a dialog[open] exists while editing', async () => {
    setup([['tea', 240]]);
    await open('Rename tea, 4 min');
    expect(document.querySelector('dialog[open]')).not.toBeNull();
  });

  it('renders a hostile label as text only', async () => {
    setup([['<img src=x onerror=alert(1)>', 240]]);
    const name = 'Rename <img src=x onerror=alert(1)>, 4 min';
    await open(name);
    expect(field()).toHaveValue('<img src=x onerror=alert(1)>');
    expect(hint()).toBe('<img src=x onerror=alert(1)> · 4 min');
    expect(document.querySelector('img')).toBeNull();
  });

  it('is axe-clean open, with an error hint', async () => {
    setup([['tea', 240]]);
    await open('Rename tea, 4 min');
    await userEvent.type(field(), 'a'.repeat(41));
    await userEvent.keyboard('{Enter}');
    const result = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(result.violations).toEqual([]);
  });
});
