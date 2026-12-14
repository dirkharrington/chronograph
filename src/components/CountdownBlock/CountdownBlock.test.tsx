import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppServicesProvider } from '../../app/services';
import { formatClock } from '../../domain/duration';
import { activeKey } from '../../storage/keys';
import { createHarness, type Harness } from '../../test/fakes/services';
import { createTimerController } from '../../timer/timerController';
import { CountdownBlock } from './CountdownBlock';
import { ProgressBar } from './ProgressBar';

const TEA = { label: 'tea', durationSeconds: 240 };
let h: Harness;

function ui() {
  return (
    <h.Wrapper>
      <CountdownBlock />
    </h.Wrapper>
  );
}

beforeEach(() => {
  document.title = 'Chronograph';
  h = createHarness();
  h.clock.advance(5_000_000); // so that "4 000 s ago" is a valid stored epoch
});
afterEach(() => {
  document.title = '';
});

describe('CountdownBlock', () => {
  it('is idle with a dimmed 0:00 and no controls', () => {
    render(ui());
    expect(screen.getByRole('heading', { level: 1, name: 'Ready' })).toHaveAttribute(
      'id',
      'timer-label',
    );
    expect(screen.getByTestId('countdown-digits')).toHaveTextContent('0:00');
    expect(screen.getByRole('timer')).toHaveAttribute('aria-live', 'off');
    expect(screen.getByRole('region', { name: 'Ready' })).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('progressbar', { name: 'Elapsed' })).toHaveAttribute(
      'aria-valuenow',
      '0',
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.title).toBe('Chronograph');
  });

  it('runs, counts down, sets the title, pauses, resumes, resets and stops', async () => {
    const user = userEvent.setup();
    render(ui());
    act(() => {
      h.services.timer.start(TEA);
    });
    expect(screen.getByRole('heading', { level: 1, name: 'tea' })).toBeInTheDocument();
    expect(screen.getByTestId('countdown-digits')).toHaveTextContent('4:00');
    expect(document.title).toBe('4:00 · tea · Chronograph');

    act(() => {
      h.scheduler.advance(60_000);
    });
    expect(screen.getByTestId('countdown-digits')).toHaveTextContent('3:00');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
    expect(document.title).toBe('3:00 · tea · Chronograph');

    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByTestId('paused-badge')).toBeInTheDocument();
    expect(document.title).toBe('Paused · 3:00 · tea');

    await user.click(screen.getByRole('button', { name: 'Resume' }));
    expect(screen.queryByTestId('paused-badge')).toBeNull();
    expect(document.title).toBe('3:00 · tea · Chronograph');

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(h.services.timer.getSnapshot().state.status).toBe('paused');
    expect(screen.getByTestId('countdown-digits')).toHaveTextContent('4:00');

    act(() => {
      h.services.timer.stop();
    });
    expect(document.title).toBe('Chronograph');
    expect(screen.getByRole('heading', { level: 1, name: 'Ready' })).toBeInTheDocument();
  });

  it('uses "Timer" and a label-free title when the timer has no label', () => {
    render(ui());
    act(() => {
      h.services.timer.start({ label: null, durationSeconds: 90 });
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Timer' })).toBeInTheDocument();
    expect(document.title).toBe('1:30 · Chronograph');
    act(() => {
      h.services.timer.pause();
    });
    expect(document.title).toBe('Paused · 1:30');
  });

  it('strips and caps a hostile label in the title and the heading', () => {
    render(ui());
    const label = `${'a'.repeat(60)}\u202Eevil`;
    act(() => {
      h.services.timer.start({ label, durationSeconds: 60 });
    });
    expect(document.title).not.toContain('\u202E');
    expect(document.title).toBe(`1:00 · ${'a'.repeat(39)}… · Chronograph`);
    expect(screen.getByRole('heading', { level: 1 }).textContent).not.toContain('\u202E');
  });

  it('strips a bidi override from a short label in the title and the heading', () => {
    render(ui());
    act(() => {
      h.services.timer.start({ label: 'te\u202Ea', durationSeconds: 60 });
    });
    expect(document.title).not.toContain('\u202E');
    expect(document.title).toBe('1:00 · tea · Chronograph');
    expect(screen.getByRole('heading', { level: 1 }).textContent).not.toContain('\u202E');
  });

  it('leaves the title alone while ringing and restores it after the ring ends', () => {
    render(ui());
    act(() => {
      h.services.timer.start({ label: 'tea', durationSeconds: 5 });
    });
    act(() => {
      h.scheduler.advance(5_000);
    });
    expect(h.services.timer.getSnapshot().state.status).toBe('ringing');
    expect(screen.getByTestId('countdown-digits')).toHaveTextContent('0:00');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(screen.queryByRole('button')).toBeNull();
    // The alarm's flasher owns the title now.
    document.title = "Time's up: tea";
    act(() => {
      h.scheduler.advance(0);
    });
    expect(document.title).toBe("Time's up: tea");
    // Silence restores the flasher base before the effect runs for the next state.
    act(() => {
      h.services.timer.stop();
    });
    expect(document.title).toBe('Chronograph');
  });

  it('takes over the title again when +1 min ends the ring', () => {
    render(ui());
    act(() => {
      h.services.timer.start({ label: 'tea', durationSeconds: 5 });
    });
    act(() => {
      h.scheduler.advance(5_000);
    });
    document.title = "Time's up: tea";
    act(() => {
      h.services.timer.addMinute();
    });
    expect(h.services.timer.getSnapshot().state.status).toBe('running');
    expect(document.title).toBe('1:00 · tea · Chronograph');
  });

  it('restores the previous title on unmount while running', () => {
    document.title = 'My page';
    const view = render(ui());
    act(() => {
      h.services.timer.start(TEA);
    });
    expect(document.title).toBe('4:00 · tea · Chronograph');
    view.unmount();
    expect(document.title).toBe('My page');
  });

  it('does not touch the title on unmount while idle', () => {
    const view = render(ui());
    document.title = 'Other';
    view.unmount();
    expect(document.title).toBe('Other');
  });

  it('does not touch the title when it boots ringing', () => {
    h.services.storage.write(activeKey, {
      status: 'running',
      timer: TEA,
      endsAtMs: h.clock.now() - 1000,
      segmentMs: 240_000,
    });
    const timer = createTimerController({
      ...h.services,
      onRingStart: () => undefined,
      onRingStop: () => undefined,
    });
    document.title = 'Flashing';
    render(
      <AppServicesProvider services={{ ...h.services, timer }}>
        <CountdownBlock />
      </AppServicesProvider>,
    );
    expect(timer.getSnapshot().state.status).toBe('ringing');
    expect(document.title).toBe('Flashing');
  });

  describe('missed note', () => {
    function missedUi() {
      const endedAtMs = h.clock.now() - 4_000_000;
      h.services.storage.write(activeKey, {
        status: 'running',
        timer: TEA,
        endsAtMs: endedAtMs,
        segmentMs: 240_000,
      });
      const timer = createTimerController({
        ...h.services,
        onRingStart: () => undefined,
        onRingStop: () => undefined,
      });
      return {
        endedAtMs,
        node: (
          <AppServicesProvider services={{ ...h.services, timer }}>
            <CountdownBlock />
          </AppServicesProvider>
        ),
        timer,
      };
    }

    it('shows what finished and when, and Dismiss removes it', async () => {
      const user = userEvent.setup();
      const m = missedUi();
      render(m.node);
      const time = new Date(m.endedAtMs).toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      });
      expect(screen.getByTestId('missed-note')).toHaveTextContent(`‘tea’ finished at ${time}`);
      expect(screen.getByRole('heading', { level: 1, name: 'Ready' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Dismiss' }));
      expect(screen.queryByTestId('missed-note')).toBeNull();
    });

    it('omits the quoted name for an unlabelled timer', () => {
      const endedAtMs = h.clock.now() - 4_000_000;
      h.services.storage.write(activeKey, {
        status: 'running',
        timer: { label: null, durationSeconds: 60 },
        endsAtMs: endedAtMs,
        segmentMs: 60_000,
      });
      const timer = createTimerController({
        ...h.services,
        onRingStart: () => undefined,
        onRingStop: () => undefined,
      });
      render(
        <AppServicesProvider services={{ ...h.services, timer }}>
          <CountdownBlock />
        </AppServicesProvider>,
      );
      expect(screen.getByTestId('missed-note')).toHaveTextContent(/^Timer finished at /);
    });
  });
});

describe('CountdownBlock adjust row (B1)', () => {
  const MINUS = '\u22121 min';
  const digits = () => screen.getByTestId('countdown-digits');
  const group = () => screen.getByRole('group', { name: 'Adjust time' });

  it('shows the group after Reset while running and paused, in order', async () => {
    const user = userEvent.setup();
    render(ui());
    act(() => {
      h.services.timer.start(TEA);
    });
    const names = () => screen.getAllByRole('button').map((b) => b.textContent);
    expect(names()).toEqual(['Clear label tea', 'Pause', 'Reset', MINUS, '+1 min']);
    expect(group()).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(names()).toEqual(['Clear label tea', 'Resume', 'Reset', MINUS, '+1 min']);
  });

  it('shows neither button when idle, idle with a missed note, or ringing', () => {
    const none = () => {
      expect(screen.queryByRole('group', { name: 'Adjust time' })).toBeNull();
      expect(screen.queryByRole('button', { name: '+1 min' })).toBeNull();
      expect(screen.queryByRole('button', { name: MINUS })).toBeNull();
    };
    const { unmount } = render(ui());
    none();
    unmount();
    h = createHarness();
    h.clock.advance(5_000_000);
    h.services.timer.start({ label: 'x', durationSeconds: 10 });
    h.scheduler.advance(10_000);
    render(ui());
    expect(h.services.timer.getSnapshot().state.status).toBe('ringing');
    none();
  });

  it('+1 min adjusts once and the digits go up by 1:00', async () => {
    const user = userEvent.setup();
    render(ui());
    act(() => {
      h.services.timer.start(TEA);
    });
    const spy = vi.spyOn(h.services.timer, 'adjust');
    await user.click(screen.getByRole('button', { name: '+1 min' }));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(60_000);
    expect(digits()).toHaveTextContent('5:00');
    await user.click(screen.getByRole('button', { name: MINUS }));
    expect(digits()).toHaveTextContent('4:00');
  });

  it('-1 min is aria-disabled at 1:00 and does nothing; enabled at 1:01', async () => {
    const user = userEvent.setup();
    render(ui());
    act(() => {
      h.services.timer.start({ label: null, durationSeconds: 61 });
    });
    const minus = screen.getByRole('button', { name: MINUS });
    expect(minus).not.toHaveAttribute('aria-disabled');
    expect(minus).not.toBeDisabled();
    minus.focus();
    act(() => {
      h.scheduler.advance(1_000);
    });
    expect(digits()).toHaveTextContent('1:00');
    expect(minus).toHaveAttribute('aria-disabled', 'true');
    expect(minus).not.toBeDisabled();
    expect(document.activeElement).toBe(minus);
    const spy = vi.spyOn(h.services.timer, 'adjust');
    await user.click(minus);
    expect(spy).not.toHaveBeenCalled();
    expect(screen.getByTestId('live-announcer')).not.toHaveTextContent('Removed');
  });

  it('+1 min is aria-disabled at a 24 h segment', () => {
    render(ui());
    act(() => {
      h.services.timer.start({ label: null, durationSeconds: 86_400 });
    });
    const plus = screen.getByRole('button', { name: '+1 min' });
    expect(plus).toHaveAttribute('aria-disabled', 'true');
    expect(plus).not.toBeDisabled();
  });
});

describe('CountdownBlock clear label (B22)', () => {
  const clearBtn = () => screen.queryByRole('button', { name: /^Clear label/ });

  it('renders after the h1, before Pause, outside the h1, with a decorative svg', () => {
    render(ui());
    act(() => {
      h.services.timer.start(TEA);
    });
    const btn = screen.getByRole('button', { name: 'Clear label tea' });
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(btn).toHaveAttribute('title', 'Clear label');
    expect(h1).toHaveTextContent(/^tea$/);
    expect(h1.contains(btn)).toBe(false);
    expect(h1.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const pause = screen.getByRole('button', { name: 'Pause' });
    expect(btn.compareDocumentPosition(pause) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const svg = btn.querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');
    expect(svg?.querySelector('title')).toBeNull();
  });

  it('clears running: heading Timer, digits kept, focus on the section, announced, title updated', async () => {
    const user = userEvent.setup();
    render(ui());
    act(() => {
      h.services.timer.start(TEA);
    });
    expect(document.title).toBe('4:00 · tea · Chronograph');
    const digits = screen.getByTestId('countdown-digits').textContent;
    await user.click(screen.getByRole('button', { name: 'Clear label tea' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Timer');
    expect(clearBtn()).toBeNull();
    expect(screen.getByTestId('countdown-digits').textContent).toBe(digits);
    expect(document.activeElement).toBe(
      document.querySelector('section[aria-labelledby="timer-label"]'),
    );
    expect(screen.getByTestId('live-announcer')).toHaveTextContent('Label cleared');
    expect(document.title).toBe('4:00 · Chronograph');
  });

  it('clears paused and keeps the badge and Resume', async () => {
    const user = userEvent.setup();
    render(ui());
    act(() => {
      h.services.timer.start(TEA);
      h.services.timer.pause();
    });
    await user.click(screen.getByRole('button', { name: 'Clear label tea' }));
    expect(screen.getByTestId('paused-badge')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
    expect(clearBtn()).toBeNull();
  });

  it('is absent for idle, missed, ringing and unnamed (positive control: named renders it)', () => {
    render(ui());
    expect(clearBtn()).toBeNull();
    act(() => {
      h.services.timer.start({ label: null, durationSeconds: 240 });
    });
    expect(clearBtn()).toBeNull();
    act(() => {
      h.services.timer.start(TEA);
    });
    expect(clearBtn()).not.toBeNull();
    act(() => {
      h.scheduler.advance(240_000);
    });
    expect(h.services.timer.getSnapshot().state.status).toBe('ringing');
    expect(clearBtn()).toBeNull();
  });

  it('does not render the missed-note idle state with the button', () => {
    h.services.storage.write(activeKey, {
      status: 'running',
      timer: TEA,
      endsAtMs: h.clock.now() - 4_000_000,
      segmentMs: 240_000,
    });
    const timer = createTimerController({
      ...h.services,
      onRingStart: () => undefined,
      onRingStop: () => undefined,
    });
    render(
      <AppServicesProvider services={{ ...h.services, timer }}>
        <CountdownBlock />
      </AppServicesProvider>,
    );
    expect(clearBtn()).toBeNull();
  });

  it('renders a hostile label as text only', () => {
    render(ui());
    act(() => {
      h.services.timer.start({ label: '<img src=x onerror=alert(1)>', durationSeconds: 60 });
    });
    expect(
      screen.getByRole('button', { name: 'Clear label <img src=x onerror=alert(1)>' }),
    ).toBeInTheDocument();
    expect(document.querySelector('section img')).toBeNull();
  });
});

describe('CountdownBlock focus target', () => {
  it('is section[aria-labelledby="timer-label"] with tabindex -1 for the CommandBar', () => {
    render(ui());
    const section = document.querySelector('section[aria-labelledby="timer-label"]');
    expect(section).not.toBeNull();
    expect(section).toHaveAttribute('tabindex', '-1');
    (section as HTMLElement).focus();
    expect(section).toHaveFocus();
  });
});

describe('ProgressBar', () => {
  it.each([
    [0.5, '50'],
    [-1, '0'],
    [7, '100'],
    [Number.NaN, '0'],
    [Number.POSITIVE_INFINITY, '0'],
    [Number.NEGATIVE_INFINITY, '0'],
  ])('maps %s to %s', (value, now) => {
    render(<ProgressBar value={value} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', now);
  });
});

describe('formatClock sanity for the title', () => {
  it('rounds up', () => {
    expect(formatClock(59_001)).toBe('1:00');
  });
});

describe('CountdownBlock accessibility (axe)', () => {
  it.each(['idle', 'running', 'paused', 'missed'] as const)(
    'has no violations when %s',
    async (s) => {
      let node = ui();
      if (s === 'missed') {
        h.services.storage.write(activeKey, {
          status: 'running',
          timer: TEA,
          endsAtMs: h.clock.now() - 4_000_000,
          segmentMs: 240_000,
        });
        const timer = createTimerController({
          ...h.services,
          onRingStart: () => undefined,
          onRingStop: () => undefined,
        });
        node = (
          <AppServicesProvider services={{ ...h.services, timer }}>
            <CountdownBlock />
          </AppServicesProvider>
        );
      }
      const { container } = render(<main>{node}</main>);
      if (s === 'running' || s === 'paused') {
        act(() => {
          h.services.timer.start(TEA);
          if (s === 'paused') h.services.timer.pause();
        });
      }
      const results = await axe.run(container, {
        // A fragment under test has no page landmarks; the 'region' rule judges whole pages (e2e covers that).
        rules: { region: { enabled: false } },
      });
      expect(results.violations).toEqual([]);
    },
  );
});
