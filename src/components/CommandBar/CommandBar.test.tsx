import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createHarness } from '../../test/fakes/services';
import { CommandBar } from './CommandBar';
import { FULL_MESSAGE, PARSE_MESSAGES } from './ParsePreview';

function setup() {
  const h = createHarness();
  render(
    <h.Wrapper>
      <section aria-labelledby="timer-label" tabIndex={-1}>
        <h1 id="timer-label">Ready</h1>
      </section>
      <CommandBar />
    </h.Wrapper>,
  );
  const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Set a timer' });
  const preview = screen.getByTestId('parse-preview');
  return { h, input, preview };
}

/** What useGlobalShortcuts does: native setter plus an input event. */
function deliverNatively(input: HTMLInputElement, value: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  act(() => {
    descriptor?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('CommandBar', () => {
  it('has the form, input attributes and description link', () => {
    const { input, preview } = setup();
    expect(screen.getByRole('form', { name: 'New timer' })).toBeInTheDocument();
    expect(input).toHaveAttribute('maxlength', '160');
    expect(input).toHaveAttribute('autocomplete', 'off');
    expect(input).toHaveAttribute('enterkeyhint', 'go');
    expect(input).toHaveAttribute('aria-describedby', 'parse-preview');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(preview).toHaveAttribute('id', 'parse-preview');
    expect(preview).toHaveTextContent(PARSE_MESSAGES.empty);
  });

  it.each([
    ['tea 4m', 'tea · 4 min'],
    ['4m', '4 min'],
    ['tea', PARSE_MESSAGES['no-duration']],
    ['0s', PARSE_MESSAGES.zero],
    ['25h', PARSE_MESSAGES['too-long']],
    [`${'a'.repeat(41)} 5m`, PARSE_MESSAGES['label-too-long']],
  ])('previews %s', async (typed, expected) => {
    const { input, preview } = setup();
    await userEvent.type(input, typed);
    expect(preview).toHaveTextContent(expected);
  });

  it('previews input-too-long for a value over the code-unit limit (bypassing maxLength)', () => {
    const { input, preview } = setup();
    deliverNatively(input, 'a'.repeat(161));
    expect(preview).toHaveTextContent(PARSE_MESSAGES['input-too-long']);
  });

  it('shows a character delivered through the native setter and input event', () => {
    const { input, preview } = setup();
    deliverNatively(input, 't');
    expect(input).toHaveValue('t');
    deliverNatively(input, 'tea 4m');
    expect(input).toHaveValue('tea 4m');
    expect(preview).toHaveTextContent('tea · 4 min');
  });

  it('starts on Enter when valid, clears, announces and moves focus to the countdown', async () => {
    const { h, input } = setup();
    await userEvent.type(input, 'tea 4m{Enter}');
    expect(input).toHaveValue('');
    expect(h.state()).toMatchObject({
      status: 'running',
      timer: { label: 'tea', durationSeconds: 240 },
    });
    expect(screen.getByText('tea, 4 min, started')).toBeInTheDocument();
    expect(document.activeElement).toBe(document.querySelector('section'));
  });

  it('starts from the Start button too, and tolerates a missing countdown section', async () => {
    const h = createHarness();
    render(
      <h.Wrapper>
        <CommandBar />
      </h.Wrapper>,
    );
    await userEvent.type(screen.getByRole('textbox'), '5m');
    await userEvent.click(screen.getByRole('button', { name: 'Start timer' }));
    expect(h.state().status).toBe('running');
  });

  it('keeps the text and marks the input invalid on Enter with a bad entry, then clears the mark on edit', async () => {
    const { h, input, preview } = setup();
    await userEvent.type(input, 'tea{Enter}');
    expect(input).toHaveValue('tea');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(preview).toHaveTextContent(PARSE_MESSAGES['no-duration']);
    expect(h.state().status).toBe('idle');
    await userEvent.type(input, ' 5m');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('treats Enter on an empty bar as invalid', async () => {
    const { input } = setup();
    await userEvent.type(input, '{Enter}');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('clears and blurs on Escape, and clears the invalid mark', async () => {
    const { input } = setup();
    await userEvent.type(input, 'tea{Enter}{Escape}');
    expect(input).toHaveValue('');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveFocus();
  });

  it('ignores Escape while composing and other keys', async () => {
    const { input } = setup();
    await userEvent.type(input, 'tea');
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true }),
    );
    expect(input).toHaveValue('tea');
    await userEvent.keyboard('{Shift}');
    expect(input).toHaveValue('tea');
  });

  describe('refusal at 4 (B16i)', () => {
    function setupFull() {
      const h = createHarness(undefined, { capacity: 4 });
      render(
        <h.Wrapper>
          <section aria-labelledby="timer-label" tabIndex={-1}>
            <h1 id="timer-label">Ready</h1>
          </section>
          <CommandBar />
        </h.Wrapper>,
      );
      for (const label of ['a', 'b', 'c', 'd']) {
        act(() => {
          h.services.timer.start({ label, durationSeconds: 600 });
          h.scheduler.advance(1100);
        });
      }
      const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Set a timer' });
      return { h, input, preview: screen.getByTestId('parse-preview') };
    }

    it('keeps the text and focus, shows the message in the error style, and records nothing', async () => {
      const { h, input, preview } = setupFull();
      const write = vi.spyOn(h.services.storage, 'write');
      await userEvent.type(input, 'soup 5m');
      expect(preview).toHaveTextContent('soup · 5 min');
      expect(preview.className).not.toContain('invalid');
      await userEvent.keyboard('{Enter}');
      expect(FULL_MESSAGE).toBe('4 timers are going. Stop one, then press Enter again.');
      expect(preview).toHaveTextContent(FULL_MESSAGE);
      expect(preview.className).toContain('invalid');
      expect(input).toHaveValue('soup 5m');
      expect(input).toHaveFocus();
      expect(h.services.timer.getSnapshot().refusedStarts).toBe(1);
      expect(write).not.toHaveBeenCalled();
      expect(h.services.recents.getSnapshot()).toHaveLength(0);
    });

    it('ends the message when the text changes or Escape is pressed', async () => {
      const { input, preview } = setupFull();
      await userEvent.type(input, 'soup 5m{Enter}');
      expect(preview).toHaveTextContent(FULL_MESSAGE);
      await userEvent.type(input, '{Backspace}');
      expect(preview).not.toHaveTextContent(FULL_MESSAGE);
      await userEvent.type(input, '{Enter}');
      expect(preview).toHaveTextContent(FULL_MESSAGE);
      await userEvent.keyboard('{Escape}');
      expect(preview).toHaveTextContent(PARSE_MESSAGES.empty);
    });

    it('ends the message when a timer stops, and Enter then starts (positive control: shown before the stop)', async () => {
      const { h, input, preview } = setupFull();
      await userEvent.type(input, 'soup 5m{Enter}');
      expect(preview).toHaveTextContent(FULL_MESSAGE);
      act(() => {
        h.services.timer.stop(h.services.timer.getSnapshot().timers[0]!.id);
      });
      expect(preview).toHaveTextContent('soup · 5 min');
      await userEvent.type(input, '{Enter}');
      expect(h.services.timer.getSnapshot().timers).toHaveLength(4);
      expect(input).toHaveValue('');
      // Filling the list again does not bring the old message back.
      await userEvent.type(input, 'x 1m');
      expect(preview).toHaveTextContent('x · 1 min');
    });
  });
});
