import { act, fireEvent, render, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppServicesProvider } from '../../app/services';
import { createHarness, type Harness } from '../../test/fakes/services';
import { formatClockTime, TimesUpAlert } from './TimesUpAlert';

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

const SPEC = { label: 'tea', durationSeconds: 60 };
// Ended 61 s before boot: one second over the 60 s limit past which a ring counts as late (design 3.3).
const LATE_STORED = {
  status: 'running',
  timer: SPEC,
  endsAtMs: 1_000_000 - 61_000,
  segmentMs: 60_000,
} as const;

function ring(h: Harness): void {
  act(() => {
    h.services.timer.start(SPEC);
    h.scheduler.advance(60_000);
  });
}

function setup(h: Harness, locked = false) {
  const audio = locked
    ? { ...h.services.audio, getStatus: () => 'locked' as const }
    : h.services.audio;
  return (
    <AppServicesProvider services={{ ...h.services, audio }}>
      <button type="button">Opener</button>
      <TimesUpAlert />
    </AppServicesProvider>
  );
}

describe('TimesUpAlert', () => {
  it('stays closed while the timer is not ringing', () => {
    const h = createHarness();
    render(setup(h));
    expect(screen.getByTestId('times-up')).not.toHaveAttribute('open');
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
  });

  it('opens when the timer rings, focuses Stop, and shows no "Ended at" for a live ring', () => {
    const h = createHarness();
    render(setup(h));
    ring(h);
    const dialog = screen.getByTestId('times-up');
    expect(dialog).toHaveAttribute('open');
    expect(dialog).toHaveAttribute('role', 'alertdialog');
    expect(screen.getByRole('heading', { name: "Time's up" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop' })).toHaveFocus();
    expect(screen.getByText('tea')).toBeInTheDocument();
    expect(screen.queryByText(/Ended at/)).toBeNull();
    expect(screen.queryByTestId('audio-locked-hint')).toBeNull();
  });

  it('Stop ends the ring, closes the dialog and returns focus to the previous element', () => {
    const h = createHarness();
    render(setup(h));
    const opener = screen.getByRole('button', { name: 'Opener' });
    opener.focus();
    ring(h);
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(h.state().status).toBe('idle');
    expect(screen.getByTestId('times-up')).not.toHaveAttribute('open');
    expect(opener).toHaveFocus();
  });

  it('+1 min restarts a one-minute segment and closes the dialog', () => {
    const h = createHarness();
    render(setup(h));
    ring(h);
    fireEvent.click(screen.getByRole('button', { name: '+1 min' }));
    expect(h.state().status).toBe('running');
    expect(screen.getByTestId('times-up')).not.toHaveAttribute('open');
  });

  it('maps Esc (cancel) to Stop and does not let the dialog close by itself', () => {
    const h = createHarness();
    render(setup(h));
    ring(h);
    const cancel = new Event('cancel', { cancelable: true });
    act(() => {
      screen.getByTestId('times-up').dispatchEvent(cancel);
    });
    expect(cancel.defaultPrevented).toBe(true);
    expect(h.state().status).toBe('idle');
  });

  it('shows "Ended at" for a ring that starts 61 s after its end (clock jump plus wake), not at exactly 60 s', () => {
    const h = createHarness();
    render(setup(h));
    act(() => {
      h.services.timer.start(SPEC);
      h.clock.advance(121_000);
      h.visibility.wake();
    });
    expect(screen.getByText(`Ended at ${formatClockTime(1_000_000 + 60_000)}`)).toBeInTheDocument();
  });

  it('shows no "Ended at" at exactly 60 s late', () => {
    const h = createHarness();
    render(setup(h));
    act(() => {
      h.services.timer.start(SPEC);
      h.clock.advance(120_000);
      h.visibility.wake();
    });
    expect(screen.queryByText(/Ended at/)).toBeNull();
  });

  it('shows "Ended at" when booted from a stored timer that ended 61 s before boot, not 30 s', () => {
    const late = createHarness(LATE_STORED);
    const first = render(setup(late));
    expect(screen.getByText(`Ended at ${formatClockTime(1_000_000 - 61_000)}`)).toBeInTheDocument();
    first.unmount();
    const recent = createHarness({
      status: 'running',
      timer: SPEC,
      endsAtMs: 1_000_000 - 30_000,
      segmentMs: 60_000,
    });
    render(setup(recent));
    expect(screen.getByTestId('times-up')).toHaveAttribute('open');
    expect(screen.queryByText(/Ended at/)).toBeNull();
  });

  it('clears "Ended at" after Stop and an on-time ring', () => {
    const h = createHarness(LATE_STORED);
    render(setup(h));
    expect(screen.getByText(/Ended at/)).toBeInTheDocument();
    act(() => h.services.timer.stop(h.first().id));
    ring(h);
    expect(screen.getByTestId('times-up')).toHaveAttribute('open');
    expect(screen.queryByText(/Ended at/)).toBeNull();
  });

  it('clears "Ended at" after +1 min and its on-time ring', () => {
    const h = createHarness(LATE_STORED);
    render(setup(h));
    fireEvent.click(screen.getByRole('button', { name: '+1 min' }));
    act(() => h.scheduler.advance(60_000));
    expect(screen.getByTestId('times-up')).toHaveAttribute('open');
    expect(screen.queryByText(/Ended at/)).toBeNull();
  });

  it('puts the late time inside the aria-describedby target', () => {
    const h = createHarness(LATE_STORED);
    render(setup(h));
    const dialog = screen.getByTestId('times-up');
    const target = document.getElementById(dialog.getAttribute('aria-describedby') as string);
    expect(target).toHaveTextContent(/Ended at \d\d:\d\d/);
  });

  it('formats single-digit hours and minutes with a leading zero', () => {
    expect(formatClockTime(new Date(2026, 0, 1, 4, 5).getTime())).toBe('04:05');
  });

  it('shows the audio-locked hint only while audio is locked', () => {
    const h = createHarness();
    render(setup(h, true));
    ring(h);
    expect(screen.getByText('Click anywhere to turn on sound')).toBeInTheDocument();
  });

  it('shows no label line for an unlabelled timer and renders hostile labels as text', () => {
    const h = createHarness();
    const { unmount } = render(setup(h));
    act(() => {
      h.services.timer.start({ label: null, durationSeconds: 60 });
      h.scheduler.advance(60_000);
    });
    expect(screen.getByTestId('times-up').querySelector('p')).toBeNull();
    act(() => h.services.timer.stop(h.first().id));
    act(() => {
      h.services.timer.start({ label: '<img src=x onerror=alert(1)>', durationSeconds: 60 });
      h.scheduler.advance(60_000);
    });
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(screen.getByTestId('times-up').querySelector('img')).toBeNull();
    unmount();
  });

  it('does not refocus a removed element on close', () => {
    const h = createHarness();
    const tree = (showTemp: boolean) => (
      <AppServicesProvider services={h.services}>
        {showTemp ? <button type="button">Temp</button> : null}
        <TimesUpAlert />
      </AppServicesProvider>
    );
    const { rerender } = render(tree(true));
    const temp = screen.getByRole('button', { name: 'Temp' });
    temp.focus();
    ring(h);
    // The opener leaves the page while the alert is open, so the saved focus target is detached at close.
    rerender(tree(false));
    act(() => h.services.timer.stop(h.first().id));
    expect(screen.getByTestId('times-up')).not.toHaveAttribute('open');
    expect(document.activeElement).not.toBe(temp);
  });

  it('reopens and refocuses Stop if the dialog is closed while still ringing', () => {
    const h = createHarness();
    render(setup(h));
    ring(h);
    const dialog = screen.getByTestId<HTMLDialogElement>('times-up');
    act(() => dialog.close());
    expect(dialog).toHaveAttribute('open');
    expect(screen.getByRole('button', { name: 'Stop' })).toHaveFocus();
  });

  it('has no axe violations while ringing on a late ring with the locked hint', async () => {
    const h = createHarness(LATE_STORED);
    const { container } = render(
      <main>
        <h1>Timer</h1>
        {setup(h, true)}
      </main>,
    );
    const results = await axe.run(container, {
      // A fragment under test has no page landmarks; the 'region' rule judges whole pages (e2e covers that).
      rules: { region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });

  describe('several ringing', () => {
    function ringMany(h: Harness, labels: readonly string[]): void {
      act(() => {
        for (const label of labels) h.services.timer.start({ label, durationSeconds: 60 });
        h.scheduler.advance(60_000);
      });
    }
    const many = () => createHarness();
    const ringingCount = (h: Harness) =>
      h.services.timer.getSnapshot().timers.filter((v) => v.state.status === 'ringing').length;
    const rowsOf = () => screen.getAllByTestId('times-up-row');
    const stopOf = (name: string) => screen.getByRole('button', { name: `Stop ${name}` });
    const dialog = () => screen.getByTestId<HTMLDialogElement>('times-up');

    it('(2) lists two rows in ringing order with named buttons, Stop all and a count', () => {
      const h = many();
      render(setup(h));
      ringMany(h, ['tea', 'rice']);
      const rows = rowsOf();
      expect(rows).toHaveLength(2);
      expect(rows[0]).toHaveTextContent('tea');
      expect(rows[1]).toHaveTextContent('rice');
      expect(screen.getByRole('button', { name: 'Stop tea' })).toHaveFocus();
      expect(screen.getByRole('button', { name: '+1 min rice' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Stop all' })).toBeInTheDocument();
      const target = document.getElementById(dialog().getAttribute('aria-describedby') as string);
      expect(target).toHaveTextContent('2 timers finished');
    });

    it('shows a late "Ended at" in a row', () => {
      const h = many();
      render(setup(h));
      act(() => {
        h.services.timer.start({ label: 'tea', durationSeconds: 60 });
        h.services.timer.start({ label: 'rice', durationSeconds: 60 });
        h.clock.advance(121_000);
        h.visibility.wake();
      });
      expect(
        within(rowsOf()[0] as HTMLElement).getByText(/Ended at \d\d:\d\d/),
      ).toBeInTheDocument();
    });

    it('a name that changes while ringing is announced with the current name (positive control: other names unchanged)', () => {
      const h = many();
      render(setup(h));
      act(() => {
        h.services.timer.start({ label: 'tea', durationSeconds: 60 });
        h.services.timer.start({ label: 'tea', durationSeconds: 61 });
        h.scheduler.advance(61_000);
      });
      const live = dialog().querySelector('[aria-live="polite"]');
      expect(stopOf('tea (2)')).toBeInTheDocument();
      fireEvent.click(stopOf('tea'));
      // the remaining row was "tea (2)" and is now "tea"
      expect(live).toHaveTextContent('tea stopped. tea still ringing.');
      expect(live).not.toHaveTextContent('tea (2)');
      // positive control: names that did not change are announced as before
      act(() => {
        h.services.timer.start({ label: 'rice', durationSeconds: 30 });
        h.scheduler.advance(30_000);
      });
      fireEvent.click(stopOf('rice'));
      expect(live).toHaveTextContent('rice stopped. tea still ringing.');
    });

    it('a join announced with a suffixed name is re-spoken with the current name when the earlier tea stops, ids unchanged', () => {
      const h = many();
      render(setup(h));
      act(() => {
        h.services.timer.start({ label: 'tea', durationSeconds: 600 });
        h.services.timer.start({ label: 'tea', durationSeconds: 61 });
        h.services.timer.start({ label: 'rice', durationSeconds: 30 });
        h.scheduler.advance(30_000);
      });
      act(() => {
        h.scheduler.advance(31_000);
      });
      const live = dialog().querySelector('[aria-live="polite"]');
      // rice rang first, then the second tea joined as "tea (2)" because the first tea is still running
      expect(live).toHaveTextContent("tea (2): time's up. 2 timers finished.");
      act(() => {
        h.services.timer.stop(h.services.timer.getSnapshot().timers[0]!.id);
      });
      // the rows are the same two, but the second tea is now just "tea"
      expect(live).toHaveTextContent("tea: time's up. 2 timers finished.");
      expect(live).not.toHaveTextContent('tea (2)');
    });

    it('(3) a join appends a row, keeps focus and is spoken; a stop is spoken', () => {
      const h = many();
      render(setup(h));
      ringMany(h, ['tea']);
      act(() => {
        h.services.timer.start({ label: 'rice', durationSeconds: 30 });
        h.scheduler.advance(30_000);
      });
      expect(rowsOf()).toHaveLength(2);
      expect(rowsOf()[1]).toHaveTextContent('rice');
      expect(screen.getByRole('button', { name: 'Stop tea' })).toHaveFocus();
      const live = dialog().querySelector('[aria-live="polite"]');
      expect(live).toHaveTextContent("rice: time's up. 2 timers finished.");
      fireEvent.click(stopOf('tea'));
      expect(live).toHaveTextContent('tea stopped. rice still ringing.');
    });

    it('speaks a +1 min and a count of those still ringing', () => {
      const h = many();
      render(setup(h));
      ringMany(h, ['a', 'b', 'c']);
      fireEvent.click(screen.getByRole('button', { name: '+1 min a' }));
      expect(dialog().querySelector('[aria-live="polite"]')).toHaveTextContent(
        'a given one more minute. 2 timers still ringing.',
      );
    });

    it('(4) Stop moves focus to the next row, the last Stop closes and returns focus', () => {
      const h = many();
      render(setup(h));
      const opener = screen.getByRole('button', { name: 'Opener' });
      opener.focus();
      ringMany(h, ['tea', 'rice']);
      fireEvent.click(stopOf('tea'));
      expect(screen.getByRole('button', { name: 'Stop' })).toHaveFocus();
      expect(dialog()).toHaveAttribute('open');
      fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
      expect(dialog()).not.toHaveAttribute('open');
      expect(opener).toHaveFocus();
    });

    it('(4) the last row going moves focus to the previous row', () => {
      const h = many();
      render(setup(h));
      ringMany(h, ['a', 'b', 'c']);
      fireEvent.click(stopOf('c'));
      expect(stopOf('b')).toHaveFocus();
    });

    it('(5) Esc stops only the focused row; on Stop all it stops nothing', () => {
      const h = many();
      render(setup(h));
      ringMany(h, ['tea', 'rice']);
      stopOf('rice').focus();
      const onAll = screen.getByRole('button', { name: 'Stop all' });
      onAll.focus();
      const none = new Event('cancel', { cancelable: true });
      act(() => {
        dialog().dispatchEvent(none);
      });
      expect(none.defaultPrevented).toBe(true);
      expect(ringingCount(h)).toBe(2);
      stopOf('rice').focus(); // positive control
      act(() => {
        dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
      });
      expect(ringingCount(h)).toBe(1);
      expect(screen.getByRole('button', { name: 'Stop' })).toHaveFocus();
    });

    it('(6) a non-cancelable cancel then close reopens on the first Stop after stopping the focused row', () => {
      const h = many();
      render(setup(h));
      ringMany(h, ['a', 'b', 'c']);
      stopOf('b').focus();
      const cancel = new Event('cancel', { cancelable: false });
      act(() => {
        dialog().dispatchEvent(cancel);
        dialog().close();
      });
      expect(cancel.defaultPrevented).toBe(false);
      expect(ringingCount(h)).toBe(2);
      expect(dialog()).toHaveAttribute('open');
      expect(stopOf('a')).toHaveFocus();
    });

    it('(7) Stop all stops the rows shown only', () => {
      const h = many();
      render(setup(h));
      ringMany(h, ['a', 'b']);
      const spy = vi.spyOn(h.services.timer, 'stopRinging');
      const shown = rowsOf().map((row) => row.getAttribute('data-timer-id'));
      fireEvent.click(screen.getByRole('button', { name: 'Stop all' }));
      expect(spy).toHaveBeenCalledWith(shown);
      expect(dialog()).not.toHaveAttribute('open');
      // A timer that rings after the render is not in the list the button was built with.
      ringMany(h, ['c', 'd']);
      const button = screen.getByRole('button', { name: 'Stop all' });
      const stale = vi.fn();
      vi.spyOn(h.services.timer, 'stopRinging').mockImplementation(stale);
      fireEvent.click(button);
      expect(stale).toHaveBeenCalledWith(rowsOf().map((row) => row.getAttribute('data-timer-id')));
    });

    describe.each([true, false])('(8) held Esc, cancel cancelable=%s', (cancelable) => {
      function keydown(repeat: boolean): KeyboardEvent {
        const event = new KeyboardEvent('keydown', {
          key: 'Escape',
          repeat,
          bubbles: true,
          cancelable: true,
        });
        act(() => {
          document.activeElement?.dispatchEvent(event);
        });
        return event;
      }
      function cancel(): void {
        act(() => {
          dialog().dispatchEvent(new Event('cancel', { cancelable }));
        });
      }

      it('stops one row for the first press and nothing for repeats; a fresh press acts again', () => {
        const h = many();
        render(setup(h));
        ringMany(h, ['a', 'b', 'c']);
        expect(keydown(false).defaultPrevented).toBe(false);
        cancel();
        expect(ringingCount(h)).toBe(2);
        for (let i = 0; i < 5; i++) {
          expect(keydown(true).defaultPrevented).toBe(true);
          cancel();
        }
        expect(ringingCount(h)).toBe(2);
        // Positive control: a fresh press stops one more.
        keydown(false);
        cancel();
        expect(ringingCount(h)).toBe(1);
      });
    });

    it('ignores other keys for the repeat guard and a repeat with one row stops nothing', () => {
      const h = many();
      render(setup(h));
      ringMany(h, ['a']);
      const other = new KeyboardEvent('keydown', { key: 'a', repeat: true, cancelable: true });
      act(() => {
        document.activeElement?.dispatchEvent(other);
      });
      expect(other.defaultPrevented).toBe(false);
      act(() => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', repeat: true, bubbles: true }),
        );
        dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
      });
      expect(ringingCount(h)).toBe(1);
    });

    it('has no axe violations listing two timers', async () => {
      const h = many();
      const { container } = render(
        <main>
          <h1>Timer</h1>
          {setup(h)}
        </main>,
      );
      ringMany(h, ['tea', 'rice']);
      const results = await axe.run(container, { rules: { region: { enabled: false } } });
      expect(results.violations).toEqual([]);
    });
  });
});
