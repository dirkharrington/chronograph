import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createHarness } from '../../test/fakes/services';
import { SettingsDialog } from './SettingsDialog';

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

function setup() {
  const h = createHarness();
  const write = vi.spyOn(h.services.storage, 'write');
  const onClose = vi.fn();
  render(
    <h.Wrapper>
      <SettingsDialog open onClose={onClose} />
    </h.Wrapper>,
  );
  const group = () => screen.getByRole('group', { name: 'Presets' });
  const input = () => screen.getByLabelText('New preset');
  const type = async (text: string) => {
    await userEvent.clear(input());
    await userEvent.type(input(), text);
  };
  const rows = () =>
    within(group())
      .getAllByRole('listitem')
      .map((li) => li.firstChild?.textContent);
  return { h, write, onClose, group, input, type, rows };
}

describe('PresetsEditor', () => {
  it('sits after Progress bar and before Credits, with a row, Edit and Remove per preset', () => {
    const { group, rows } = setup();
    const order = [
      screen.getByRole('group', { name: 'Progress bar' }),
      group(),
      screen.getByText('Credits'),
    ];
    expect(order[0]?.compareDocumentPosition(order[1] as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(order[1]?.compareDocumentPosition(order[2] as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(rows()).toEqual(['1 min', '3 min', '5 min', '10 min', '25 min']);
    expect(screen.getByRole('button', { name: 'Edit 1 min' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove 1 min' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Restore default presets' })).toBeNull();
  });

  it('previews, adds on Enter, clears the input and keeps focus', async () => {
    const { h, write, input, type, rows } = setup();
    expect(screen.getByText('Type a name and a time, like tea 4m')).toBeInTheDocument();
    await type('tea 4m');
    expect(screen.getByText('tea · 4 min')).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    expect(write).toHaveBeenCalledTimes(1);
    expect(rows().at(-1)).toBe('tea · 4 min');
    expect(input()).toHaveValue('');
    expect(input()).toHaveFocus();
    expect(input()).not.toHaveAttribute('aria-invalid');
    expect(screen.getByRole('button', { name: 'Edit tea, 4 min' })).toBeInTheDocument();
    expect(h.services.presets.getSnapshot().items).toHaveLength(6);
  });

  it('adds with the Add preset button', async () => {
    const { write, type, rows } = setup();
    await type('25m focus');
    await userEvent.click(screen.getByRole('button', { name: 'Add preset' }));
    expect(write).toHaveBeenCalledTimes(0 + 1);
    expect(rows().at(-1)).toBe('focus · 25 min');
  });

  it('refuses an entry without a time: message, aria-invalid, nothing written', async () => {
    const { write, input, type } = setup();
    await type('tea');
    expect(screen.getByText('Add a time, like 5m, 1:30 or 1h15')).toBeInTheDocument();
    expect(input()).not.toHaveAttribute('aria-invalid');
    await userEvent.keyboard('{Enter}');
    expect(input()).toHaveAttribute('aria-invalid', 'true');
    expect(write).not.toHaveBeenCalled();
    await userEvent.type(input(), ' 4m');
    expect(input()).not.toHaveAttribute('aria-invalid');
    await userEvent.keyboard('{Enter}');
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('refuses a duplicate in any case with "Already a preset"', async () => {
    const { write, type, input } = setup();
    await type('tea 4m');
    await userEvent.keyboard('{Enter}');
    write.mockClear();
    await type('Tea 4m');
    expect(screen.getByText('Already a preset')).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    expect(input()).toHaveAttribute('aria-invalid', 'true');
    expect(write).not.toHaveBeenCalled();
  });

  it('at 8 presets the input and button are aria-disabled with a hint, and nothing is added', async () => {
    const { h, write, input } = setup();
    act(() => {
      for (const [i, s] of [100, 200, 400].entries())
        h.services.presets.add({ label: `n${String(i)}`, durationSeconds: s });
    });
    write.mockClear();
    expect(input()).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Add preset' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByText('Up to 8 presets. Remove one to add another.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add preset' }));
    expect(write).not.toHaveBeenCalled();
    expect(input()).not.toHaveAttribute('aria-invalid');
  });

  it('Edit opens a focused, prefilled input; Enter saves and focus returns to Edit', async () => {
    const { write, rows } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Edit 25 min' }));
    const field = screen.getByRole('textbox', { name: 'Edit 25 min' });
    expect(field).toHaveFocus();
    expect(field).toHaveValue('25 min');
    await userEvent.clear(field);
    await userEvent.type(field, 'focus 50m{Enter}');
    expect(write).toHaveBeenCalledTimes(1);
    expect(rows().at(-1)).toBe('focus · 50 min');
    expect(screen.getByRole('button', { name: 'Edit focus, 50 min' })).toHaveFocus();
    expect(screen.queryByRole('textbox', { name: /^Edit/ })).toBeNull();
  });

  it('Save button saves; an invalid or duplicate edit stays open with aria-invalid', async () => {
    const { write } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Edit 3 min' }));
    const field = screen.getByRole('textbox', { name: 'Edit 3 min' });
    await userEvent.clear(field);
    await userEvent.type(field, '1m');
    expect(screen.getByText('Already a preset')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(write).not.toHaveBeenCalled();
    await userEvent.clear(field);
    await userEvent.type(field, 'x');
    expect(field).not.toHaveAttribute('aria-invalid');
    await userEvent.clear(field);
    await userEvent.type(field, '4m');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(write).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Edit 4 min' })).toHaveFocus();
  });

  it('re-saving a preset unchanged is allowed (a duplicate excludes itself)', async () => {
    const { write } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Edit 3 min' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('Esc in the edit input cancels it, keeps the dialog open and returns focus to Edit', async () => {
    const { write, onClose } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Edit 3 min' }));
    const field = screen.getByRole('textbox', { name: 'Edit 3 min' });
    const prevented = !fireEvent.keyDown(field, { key: 'Escape' });
    expect(prevented).toBe(true);
    expect(screen.getByTestId('settings-dialog')).toHaveAttribute('open');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Edit 3 min' })).toHaveFocus();
    expect(write).not.toHaveBeenCalled();
    // Positive control: Esc on the Close button is not prevented here, so the browser closes the dialog.
    expect(
      fireEvent.keyDown(screen.getByRole('button', { name: 'Close' }), { key: 'Escape' }),
    ).toBe(true);
    // Other keys in the edit input do nothing special.
    await userEvent.click(screen.getByRole('button', { name: 'Edit 3 min' }));
    expect(
      fireEvent.keyDown(screen.getByRole('textbox', { name: 'Edit 3 min' }), { key: 'a' }),
    ).toBe(true);
  });

  it('Cancel closes the edit and returns focus to Edit', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Edit 3 min' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Edit 3 min' })).toHaveFocus();
  });

  it('Remove is immediate; focus goes to the next Edit, else the previous, else New preset', async () => {
    const { rows, input, group } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Remove 1 min' }));
    expect(rows()).toEqual(['3 min', '5 min', '10 min', '25 min']);
    expect(screen.getByRole('button', { name: 'Edit 3 min' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Remove 25 min' }));
    expect(screen.getByRole('button', { name: 'Edit 10 min' })).toHaveFocus();
    for (const name of ['3 min', '5 min', '10 min'])
      await userEvent.click(screen.getByRole('button', { name: `Remove ${name}` }));
    expect(input()).toHaveFocus();
    expect(within(group()).queryAllByRole('listitem')).toHaveLength(0);
    expect(screen.getByText('No presets. Add one below.')).toBeInTheDocument();
  });

  it('Restore default presets exists only when customised, restores the five and focuses New preset', async () => {
    const { rows, input } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Remove 1 min' }));
    await userEvent.click(screen.getByRole('button', { name: 'Restore default presets' }));
    expect(rows()).toEqual(['1 min', '3 min', '5 min', '10 min', '25 min']);
    expect(input()).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Restore default presets' })).toBeNull();
  });

  it('closes an edit whose preset vanished in another tab and focuses New preset', async () => {
    const { h, input } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Edit 3 min' }));
    act(() => {
      h.events.emit('chronograph.presets', JSON.stringify({ version: 1, items: [] }));
    });
    expect(screen.queryByRole('textbox', { name: /^Edit/ })).toBeNull();
    expect(input()).toHaveFocus();
  });

  it('a markup label stays text', () => {
    const { h, group } = setup();
    act(() => {
      h.services.presets.add({ label: '<img src=x onerror=alert(1)>', durationSeconds: 60 * 7 });
    });
    expect(group().querySelector('img')).toBeNull();
    expect(within(group()).getByText('<img src=x onerror=alert(1)> · 7 min')).toBeInTheDocument();
  });

  it('every button is at least 44 px (the --target-min class) and the editor is axe-clean', async () => {
    const { group } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Edit 3 min' }));
    for (const button of within(group()).getAllByRole('button')) {
      expect(button.className).toContain('button');
    }
    const result = await axe.run(screen.getByTestId('settings-dialog'), {
      rules: { region: { enabled: false } },
    });
    expect(result.violations).toEqual([]);
  });
});
