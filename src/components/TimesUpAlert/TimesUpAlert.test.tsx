import { act, fireEvent, render, screen } from '@testing-library/react';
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
    expect(h.services.timer.getSnapshot().state.status).toBe('idle');
    expect(screen.getByTestId('times-up')).not.toHaveAttribute('open');
    expect(opener).toHaveFocus();
  });

  it('+1 min restarts a one-minute segment and closes the dialog', () => {
    const h = createHarness();
    render(setup(h));
    ring(h);
    fireEvent.click(screen.getByRole('button', { name: '+1 min' }));
    expect(h.services.timer.getSnapshot().state.status).toBe('running');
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
    expect(h.services.timer.getSnapshot().state.status).toBe('idle');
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
    act(() => h.services.timer.stop());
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
    act(() => h.services.timer.stop());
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
    act(() => h.services.timer.stop());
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
});
