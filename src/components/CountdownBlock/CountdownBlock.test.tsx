import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppServicesProvider } from '../../app/services';
import { formatClock } from '../../domain/duration';
import { activeKey } from '../../storage/keys';
import { createFakeUuids } from '../../test/fakes/fakeIds';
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
    expect(h.state().status).toBe('paused');
    expect(screen.getByTestId('countdown-digits')).toHaveTextContent('4:00');

    act(() => {
      h.services.timer.stop(h.first().id);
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
      h.services.timer.pause(h.first().id);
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
    expect(h.state().status).toBe('ringing');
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
      h.services.timer.stop(h.first().id);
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
      h.services.timer.addMinute(h.first().id);
    });
    expect(h.state().status).toBe('running');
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
      // Ended just now: boot restores a stored timer that ended 60 minutes ago or less as ringing (design 3.3).
      endsAtMs: h.clock.now() - 1000,
      segmentMs: 240_000,
    });
    const timer = createTimerController({
      ...h.services,
      newId: createFakeUuids(),
      onRingingChange: () => undefined,
    });
    document.title = 'Flashing';
    render(
      <AppServicesProvider services={{ ...h.services, timer }}>
        <CountdownBlock />
      </AppServicesProvider>,
    );
    expect(timer.getSnapshot().timers[0]?.state.status).toBe('ringing');
    expect(document.title).toBe('Flashing');
  });

  describe('in focus view', () => {
    it('keeps label, digits, progress, Pause and Reset; drops Clear label and adjust', () => {
      render(ui());
      act(() => {
        h.services.timer.start(TEA);
      });
      expect(screen.getByRole('button', { name: 'Clear label tea' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '+1 min' })).toBeInTheDocument();
      act(() => {
        h.services.focusView.enter();
      });
      expect(screen.getByRole('heading', { level: 1, name: 'tea' })).toBeInTheDocument();
      expect(screen.getByTestId('countdown-digits')).toBeInTheDocument();
      expect(screen.getByRole('progressbar')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Clear label tea' })).toBeNull();
      expect(screen.queryByRole('button', { name: '+1 min' })).toBeNull();
      expect(screen.queryByRole('button', { name: '\u22121 min' })).toBeNull();
    });

    it('hides the missed note and keeps it outside focus view', () => {
      // 4 000 s is past that 60 minute window, so boot reports a missed timer instead of a ring.
      const endedAtMs = h.clock.now() - 4_000_000;
      h.services.storage.write(activeKey, {
        status: 'running',
        timer: TEA,
        endsAtMs: endedAtMs,
        segmentMs: 240_000,
      });
      const timer = createTimerController({
        ...h.services,
        newId: createFakeUuids(),
        onRingingChange: () => undefined,
      });
      render(
        <AppServicesProvider services={{ ...h.services, timer }}>
          <CountdownBlock />
        </AppServicesProvider>,
      );
      expect(screen.getByTestId('missed-note')).toBeInTheDocument();
      act(() => {
        h.services.focusView.enter();
      });
      expect(screen.queryByTestId('missed-note')).toBeNull();
    });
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
        newId: createFakeUuids(),
        onRingingChange: () => undefined,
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
        newId: createFakeUuids(),
        onRingingChange: () => undefined,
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
    expect(names()).toEqual(['Clear label tea', 'Pause', 'Reset', 'Stop', MINUS, '+1 min']);
    expect(group()).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(names()).toEqual(['Clear label tea', 'Resume', 'Reset', 'Stop', MINUS, '+1 min']);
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
    expect(h.state().status).toBe('ringing');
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
    expect(spy).toHaveBeenCalledWith(h.first().id, 60_000);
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
    // Focused before it turns off: aria-disabled must not move focus away (unlike the disabled attribute).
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
      h.services.timer.pause(h.first().id);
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
    expect(h.state().status).toBe('ringing');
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
      newId: createFakeUuids(),
      onRingingChange: () => undefined,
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

/** The drawn width and the announced value must be the same number (B20). */
function expectBar(percent: number, name: 'Elapsed' | 'Remaining') {
  const bar = screen.getByRole('progressbar', { name });
  expect(bar).toHaveAttribute('aria-valuenow', String(percent));
  expect(bar.firstElementChild).toHaveStyle({ width: `${percent}%` });
  expect(screen.getAllByRole('progressbar')).toHaveLength(1);
}

describe('ProgressBar (B20)', () => {
  const cases: [number, number, number][] = [
    [0, 0, 100],
    [0.125, 13, 87],
    [0.5, 50, 50],
    [0.995, 100, 0],
    [1, 100, 0],
    [-0.2, 0, 100],
    [1.3, 100, 0],
    [Number.NaN, 0, 100],
    [Number.POSITIVE_INFINITY, 0, 100],
  ];

  describe.each(['running', 'paused'] as const)('while %s', (status) => {
    it.each(cases)('f=%s: fill %s "Elapsed", drain %s "Remaining"', (f, fill, drain) => {
      const { unmount } = render(<ProgressBar value={f} status={status} direction="fill" />);
      expectBar(fill, 'Elapsed');
      unmount();
      render(<ProgressBar value={f} status={status} direction="drain" />);
      expectBar(drain, 'Remaining');
    });
  });

  it('is empty when idle in both directions (positive control: running at 0 with drain is full)', () => {
    for (const direction of ['fill', 'drain'] as const) {
      const { unmount } = render(<ProgressBar value={0} status="idle" direction={direction} />);
      expectBar(0, direction === 'fill' ? 'Elapsed' : 'Remaining');
      unmount();
    }
    render(<ProgressBar value={0} status="running" direction="drain" />);
    expectBar(100, 'Remaining');
  });

  it('is full with fill and empty with drain when ringing', () => {
    const { unmount } = render(<ProgressBar value={1} status="ringing" direction="fill" />);
    expectBar(100, 'Elapsed');
    unmount();
    render(<ProgressBar value={1} status="ringing" direction="drain" />);
    expectBar(0, 'Remaining');
  });
});

describe('CountdownBlock progress direction (B20)', () => {
  it('idle with a missed note is 0 in both directions', () => {
    const endedAtMs = h.clock.now() - 4_000_000;
    h.services.storage.write(activeKey, {
      status: 'running',
      timer: TEA,
      endsAtMs: endedAtMs,
      segmentMs: 240_000,
    });
    const timer = createTimerController({
      ...h.services,
      newId: createFakeUuids(),
      onRingingChange: () => undefined,
    });
    const node = (
      <AppServicesProvider services={{ ...h.services, timer }}>
        <CountdownBlock />
      </AppServicesProvider>
    );
    const { unmount } = render(node);
    expect(screen.getByTestId('missed-note')).toBeInTheDocument();
    expectBar(0, 'Elapsed');
    unmount();
    h.services.settings.update({ progressDirection: 'drain' });
    render(node);
    expect(screen.getByTestId('missed-note')).toBeInTheDocument();
    expectBar(0, 'Remaining');
  });

  it('goes through the real reducer: pause, +1 min and -1 min keep fill and drain adding to 100', () => {
    render(ui());
    act(() => {
      h.services.timer.start(TEA);
      h.scheduler.advance(180_000);
      h.services.timer.togglePause(h.first().id);
    });
    expect(h.state().status).toBe('paused');
    expectBar(75, 'Elapsed');
    act(() => {
      h.services.settings.update({ progressDirection: 'drain' });
    });
    expectBar(25, 'Remaining');
    act(() => {
      h.services.timer.adjust(h.first().id, 60_000);
    });
    expectBar(40, 'Remaining');
    act(() => {
      h.services.settings.update({ progressDirection: 'fill' });
    });
    expectBar(60, 'Elapsed');
    act(() => {
      h.services.timer.adjust(h.first().id, -60_000);
    });
    expectBar(75, 'Elapsed');
  });

  it('starts, resets and adds a minute at 100 with drain', () => {
    h.services.settings.update({ progressDirection: 'drain' });
    render(ui());
    act(() => {
      h.services.timer.start({ label: 'x', durationSeconds: 10 });
    });
    expectBar(100, 'Remaining');
    act(() => {
      h.scheduler.advance(5_000);
    });
    expectBar(50, 'Remaining');
    act(() => {
      h.services.timer.reset(h.first().id);
    });
    expectBar(100, 'Remaining');
    act(() => {
      h.services.timer.togglePause(h.first().id);
      h.scheduler.advance(10_000);
    });
    expect(h.state().status).toBe('ringing');
    expectBar(0, 'Remaining');
    act(() => {
      h.services.timer.addMinute(h.first().id);
    });
    expect(h.state().status).toBe('running');
    expectBar(100, 'Remaining');
  });

  it('flips a running bar from 75 elapsed to 25 remaining when the setting changes', () => {
    render(ui());
    act(() => {
      h.services.timer.start(TEA);
      h.scheduler.advance(180_000);
    });
    expectBar(75, 'Elapsed');
    act(() => {
      h.services.settings.update({ progressDirection: 'drain' });
    });
    expectBar(25, 'Remaining');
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
          newId: createFakeUuids(),
          onRingingChange: () => undefined,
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
          if (s === 'paused') h.services.timer.pause(h.first().id);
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
