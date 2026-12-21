import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createHarness } from '../../test/fakes/services';
import { KeyboardShortcuts } from './KeyboardShortcuts';

function setup(altDigitsTaken: boolean) {
  const h = createHarness(undefined, {
    device: { appleTouch: false, mobile: false, audioSession: false, altDigitsTaken },
  });
  render(<KeyboardShortcuts />, { wrapper: h.Wrapper });
  return screen.getByTestId('keyboard-shortcuts');
}

const pairs = (root: HTMLElement) =>
  [...root.querySelectorAll('dt')].map((dt) => [
    dt.textContent,
    dt.nextElementSibling?.textContent,
  ]);

describe('KeyboardShortcuts', () => {
  it('is a closed details with the summary, listing the seven rows', () => {
    const root = setup(false);
    expect(root.tagName).toBe('DETAILS');
    expect(root).not.toHaveAttribute('open');
    expect(root.querySelector('summary')).toHaveTextContent('Keyboard shortcuts');
    expect(pairs(root)).toEqual([
      ['Alt+Shift+1 to 9, 0', 'Restart card 1 to 10. Pinned cards come first.'],
      ['Alt+1 to 9, 0', 'The same.'],
      ['/ or start typing', 'Go to the new timer box.'],
      ['Enter', 'Start the timer you typed.'],
      ['Space', "Pause or resume. With several timers, the one you're in."],
      [
        'Esc',
        "Stop the timer. With several timers, the one you're in. In focus view, leave focus view instead.",
      ],
      [
        'Alt+Shift+F',
        'Focus view: show only the timer and keep the screen on. The same keys leave it.',
      ],
    ]);
  });

  it('drops the Alt+1 row where Alt+digit is taken, and keeps the other six', () => {
    const root = setup(true);
    expect(pairs(root).map(([keys]) => keys)).toEqual([
      'Alt+Shift+1 to 9, 0',
      '/ or start typing',
      'Enter',
      'Space',
      'Esc',
      'Alt+Shift+F',
    ]);
  });

  it('puts each key in its own kbd', () => {
    const root = setup(false);
    const first = root.querySelector('dt');
    expect([...(first?.querySelectorAll('kbd') ?? [])].map((k) => k.textContent)).toEqual([
      'Alt',
      'Shift',
      '1',
      '9',
      '0',
    ]);
  });

  it('puts each key of the focus view row in its own kbd', () => {
    const root = setup(false);
    const last = [...root.querySelectorAll('dt')].at(-1);
    expect([...(last?.querySelectorAll('kbd') ?? [])].map((k) => k.textContent)).toEqual([
      'Alt',
      'Shift',
      'F',
    ]);
  });

  it('has the exact note and no live region', () => {
    const root = setup(false);
    expect(root.querySelector('p')?.textContent).toBe(
      'On a Mac, Alt is Option. Use the number keys above the letters, not the number pad. With a screen reader in browse mode, switch to focus mode if a key does nothing.',
    );
    expect(root.querySelector('[aria-live], [role="status"]')).toBeNull();
  });
});
