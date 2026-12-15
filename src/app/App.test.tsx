import { act, fireEvent, render, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { StrictMode } from 'react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { TimerState } from '../domain/timerMachine';
import { createFakeFullscreen } from '../test/fakes/fullscreen';
import { createHarness, type Harness } from '../test/fakes/services';
import type { PwaStatus } from '../components/Toasts/Toasts';
import { App } from './App';
import { AppServicesProvider } from './services';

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

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute('data-theme');
});

const SPEC = { label: 'tea', durationSeconds: 60 };
const QUIET: PwaStatus = {
  offlineReady: false,
  needRefresh: false,
  update: () => Promise.resolve(),
  dismiss: () => undefined,
};
const useQuiet = (): PwaStatus => QUIET;

function mount(h: Harness, usePwa: () => PwaStatus = useQuiet) {
  return render(
    <h.Wrapper>
      <App usePwa={usePwa} />
    </h.Wrapper>,
  );
}

function stored(endedSecondsAgo: number): TimerState {
  return {
    status: 'running',
    timer: SPEC,
    endsAtMs: 1_000_000 - endedSecondsAgo * 1000,
    segmentMs: 60_000,
  };
}

describe('App landmarks and structure', () => {
  it('has Background first, a header, and a main with timer, form and recents', () => {
    const h = createHarness();
    const { container } = mount(h);
    expect(container.firstElementChild).toHaveAttribute('data-testid', 'background');
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('banner')).toHaveTextContent('Chronograph');
    const main = screen.getByRole('main');
    expect(within(main).getByRole('heading', { level: 1, name: 'Ready' })).toHaveAttribute(
      'id',
      'timer-label',
    );
    expect(within(main).getByRole('timer')).toBeInTheDocument();
    expect(within(main).getByRole('progressbar', { name: 'Elapsed' })).toBeInTheDocument();
    expect(within(main).getByRole('form', { name: 'New timer' })).toBeInTheDocument();
    expect(within(main).getByRole('region', { name: 'Recent' })).toBeInTheDocument();
    expect(within(main).getByRole('heading', { level: 2, name: 'Recent' })).toHaveAttribute(
      'id',
      'recents-heading',
    );
    expect(within(main).getByRole('list', { name: 'Presets' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute(
      'aria-haspopup',
      'dialog',
    );
  });

  it('has exactly one polite live region besides the toast status', () => {
    const h = createHarness();
    const { container } = mount(h);
    expect(container.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
    expect(container.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(screen.getByTestId('toasts')).toHaveAttribute('role', 'status');
  });
});

describe('text-on-photo switch', () => {
  it('marks the shell data-bg=photo only while a photo background is active', () => {
    const h = createHarness();
    const { container } = mount(h);
    const shell = container.querySelector('[data-bg]');
    expect(shell).toHaveAttribute('data-bg', 'plain');
    act(() => {
      h.services.settings.update({ backgroundId: 'mavora-lake' });
    });
    expect(shell).toHaveAttribute('data-bg', 'photo');
  });

  it('is photo while rotating, even when the fixed background is Plain', () => {
    const h = createHarness();
    const { container } = mount(h);
    const shell = container.querySelector('[data-bg]');
    act(() => {
      h.services.settings.update({
        rotation: { intervalMinutes: 15, anchorAtMs: 1, startBackgroundId: 'mavora-lake' },
      });
    });
    expect(h.services.settings.getSnapshot().backgroundId).toBe('plain');
    expect(shell).toHaveAttribute('data-bg', 'photo');
  });
});

describe('TimesUpAlert is always mounted', () => {
  it('is in the first commit while idle, and the same element persists through ring and stop', () => {
    const h = createHarness();
    mount(h);
    const dialog = screen.getByTestId('times-up');
    expect(dialog).not.toHaveAttribute('open');
    act(() => {
      h.services.timer.start(SPEC);
    });
    expect(screen.getByTestId('times-up')).toBe(dialog);
    act(() => {
      h.scheduler.advance(60_000);
    });
    expect(screen.getByTestId('times-up')).toBe(dialog);
    expect(dialog).toHaveAttribute('open');
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.getByTestId('times-up')).toBe(dialog);
    expect(dialog).not.toHaveAttribute('open');
  });

  it('is present in the very first commit when the app boots already ringing', () => {
    const h = createHarness({ status: 'ringing', timer: SPEC, endedAtMs: 999_000 });
    mount(h);
    expect(screen.getByTestId('times-up')).toHaveAttribute('open');
  });

  it('boot with a ring 61 s late shows "Ended at"', () => {
    const h = createHarness(stored(61));
    mount(h);
    expect(screen.getByTestId('times-up')).toHaveAttribute('open');
    expect(screen.getByText(/Ended at/)).toBeInTheDocument();
  });

  it('boot with a ring 30 s late shows no "Ended at"', () => {
    const h = createHarness(stored(30));
    mount(h);
    expect(screen.getByTestId('times-up')).toHaveAttribute('open');
    expect(screen.queryByText(/Ended at/)).toBeNull();
  });

  it('a timer started in the session and fired on time shows no "Ended at"', () => {
    const h = createHarness();
    mount(h);
    act(() => {
      h.services.timer.start(SPEC);
      h.scheduler.advance(60_000);
    });
    expect(screen.getByTestId('times-up')).toHaveAttribute('open');
    expect(screen.queryByText(/Ended at/)).toBeNull();
  });

  it('a wake after the clock jumped 5 min past the end shows "Ended at"', () => {
    const h = createHarness();
    mount(h);
    act(() => {
      h.services.timer.start(SPEC);
      h.scheduler.advance(60_000);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    act(() => {
      h.services.timer.start(SPEC);
    });
    act(() => {
      h.clock.advance(60_000 + 5 * 60_000); // sleep: no timeout fires
      h.visibility.wake();
    });
    expect(screen.getByTestId('times-up')).toHaveAttribute('open');
    expect(screen.getByText(/Ended at/)).toBeInTheDocument();
  });
});

describe('Settings dialog wiring', () => {
  it('opens from the Settings button and returns focus to it on close', () => {
    const h = createHarness();
    mount(h);
    const button = screen.getByRole('button', { name: 'Settings' });
    fireEvent.click(button);
    const dialog = screen.getByTestId('settings-dialog');
    expect(dialog).toHaveAttribute('open');
    expect(within(dialog).getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    act(() => {
      (dialog as HTMLDialogElement).close();
    });
    expect(dialog).not.toHaveAttribute('open');
    expect(button).toHaveFocus();
  });

  it('applies the theme setting to the root element', () => {
    const h = createHarness();
    mount(h);
    act(() => {
      h.services.settings.update({ theme: 'dark' });
    });
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });
});

describe('global shortcuts', () => {
  it('a printable key focuses the command bar and Space toggles a running timer', () => {
    const h = createHarness();
    mount(h);
    fireEvent.keyDown(document.body, { key: 'x' });
    expect(screen.getByRole('textbox', { name: 'Set a timer' })).toHaveFocus();
    expect(screen.getByRole('textbox', { name: 'Set a timer' })).toHaveValue('x');
    act(() => {
      h.services.timer.start(SPEC);
    });
    fireEvent.keyDown(document.body, { key: ' ', code: 'Space' });
    expect(screen.getByTestId('paused-badge')).toBeInTheDocument();
  });
});

describe('Alt+digit shortcuts', () => {
  it('map to recents only, never to the presets', () => {
    const h = createHarness();
    mount(h);
    fireEvent.keyDown(document.body, { key: '1', code: 'Digit1', altKey: true });
    expect(h.services.timer.getSnapshot().state.status).toBe('idle');
    act(() => {
      h.services.recents.add({ label: 'tea', durationSeconds: 240 });
    });
    fireEvent.keyDown(document.body, { key: '1', code: 'Digit1', altKey: true, shiftKey: true });
    expect(h.services.timer.getSnapshot().state).toMatchObject({
      status: 'running',
      timer: { label: 'tea', durationSeconds: 240 },
    });
  });
});

describe('audio unlock', () => {
  type Status = 'locked' | 'ready' | 'unsupported';

  /** A stub AudioService whose status the test drives through its subscribe listeners. */
  function setup(
    initial: Status = 'locked',
    unlock: () => Promise<void> = () => Promise.resolve(),
  ) {
    const h = createHarness();
    let status: Status = initial;
    const listeners = new Set<() => void>();
    const unlockSpy = vi.fn(unlock);
    const audio = {
      ...h.services.audio,
      getStatus: () => status,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      unlock: unlockSpy,
    };
    const set = (next: Status) => {
      status = next;
      act(() => {
        for (const l of [...listeners]) l();
      });
    };
    const ui = (
      <AppServicesProvider services={{ ...h.services, audio }}>
        <App usePwa={useQuiet} />
      </AppServicesProvider>
    );
    // Other components (TimesUpAlert, SettingsDialog) subscribe to the audio status too; count them once.
    const baseline = render(
      <AppServicesProvider
        services={{ ...h.services, audio: { ...audio, getStatus: () => 'ready' } }}
      >
        <App usePwa={useQuiet} />
      </AppServicesProvider>,
    );
    const others = listeners.size;
    baseline.unmount();
    return { ui, unlockSpy, listeners, set, others };
  }

  const GESTURES: readonly (readonly [string, () => void])[] = [
    ['pointerup', () => fireEvent.pointerUp(document.body)],
    ['click', () => fireEvent.click(document.body)],
    ['keydown', () => fireEvent.keyDown(document.body, { key: 'Shift' })],
  ];

  it.each(GESTURES)('%s unlocks once while locked', (_name, gesture) => {
    const t = setup();
    render(t.ui);
    expect(t.unlockSpy).not.toHaveBeenCalled();
    gesture();
    expect(t.unlockSpy).toHaveBeenCalledTimes(1);
  });

  it('Escape unlocks too, and the listeners stay: three gestures give three calls', () => {
    const t = setup();
    render(t.ui);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    fireEvent.pointerUp(document.body);
    fireEvent.click(document.body);
    expect(t.unlockSpy).toHaveBeenCalledTimes(3);
  });

  it.each(['ready', 'unsupported'] as const)('stops listening once the status is %s', (next) => {
    const t = setup();
    render(t.ui);
    t.set(next);
    for (const [, gesture] of GESTURES) gesture();
    // Once ready, only the recovery listeners (pointerup, keydown) call unlock(); click does not.
    expect(t.unlockSpy).toHaveBeenCalledTimes(next === 'ready' ? 2 : 0);
    expect(t.listeners.size).toBe(t.others);
  });

  it('a status notification that is still locked keeps the listeners', () => {
    const t = setup();
    render(t.ui);
    t.set('locked');
    fireEvent.pointerUp(document.body);
    expect(t.unlockSpy).toHaveBeenCalledTimes(1);
  });

  it('when ready, visibility, pageshow and gestures ask unlock() to recover the context', () => {
    const t = setup('ready');
    render(t.ui);
    fireEvent.pointerUp(document.body);
    fireEvent.keyDown(document.body, { key: 'a' });
    fireEvent(window, new Event('pageshow'));
    expect(t.unlockSpy).toHaveBeenCalledTimes(3);
    const vis = vi.spyOn(document, 'visibilityState', 'get');
    vis.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(t.unlockSpy).toHaveBeenCalledTimes(3);
    vis.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(t.unlockSpy).toHaveBeenCalledTimes(4);
    vis.mockRestore();
  });

  it('recovery ignores events while locked and swallows a rejection', async () => {
    const t = setup('locked');
    const { unmount } = render(t.ui);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(t.unlockSpy).not.toHaveBeenCalled();
    unmount();
    const r = setup('ready', () => Promise.reject(new Error('blocked')));
    const view = render(r.ui);
    fireEvent(window, new Event('pageshow'));
    await Promise.resolve();
    expect(r.unlockSpy).toHaveBeenCalledTimes(1);
    view.unmount();
    fireEvent(window, new Event('pageshow'));
    expect(r.unlockSpy).toHaveBeenCalledTimes(1);
  });

  it('adds no listener when audio is already ready', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const t = setup('ready');
    render(t.ui);
    // The shortcut hook has its own non-capture keydown listener; ours are the capture ones.
    const captured = add.mock.calls.filter((c) => c[2] === true).map((c) => c[0]);
    expect(captured).toEqual([]);
    expect(t.listeners.size).toBe(t.others);
  });

  it('a pointerdown alone never unlocks; touch works with pointerup and no prior pointerdown', () => {
    const t = setup();
    render(t.ui);
    fireEvent.pointerDown(document.body);
    expect(t.unlockSpy).not.toHaveBeenCalled();
    fireEvent.pointerUp(document.body);
    expect(t.unlockSpy).toHaveBeenCalledTimes(1);
  });

  it('swallows a rejected unlock and the next gesture calls again', async () => {
    const t = setup('locked', () => Promise.reject(new Error('blocked')));
    render(t.ui);
    fireEvent.pointerUp(document.body);
    await Promise.resolve();
    fireEvent.click(document.body);
    await Promise.resolve();
    expect(t.unlockSpy).toHaveBeenCalledTimes(2);
  });

  it('unmount while locked removes all three capture listeners and unsubscribes', () => {
    const remove = vi.spyOn(document, 'removeEventListener');
    const t = setup();
    const view = render(t.ui);
    expect(t.listeners.size).toBe(t.others + 1);
    view.unmount();
    expect(t.listeners.size).toBe(0);
    for (const name of ['pointerup', 'click', 'keydown']) {
      expect(remove.mock.calls.some((c) => c[0] === name && c[2] === true)).toBe(true);
    }
    for (const [, gesture] of GESTURES) gesture();
    expect(t.unlockSpy).not.toHaveBeenCalled();
  });

  it('under StrictMode exactly one set of listeners stays attached', () => {
    const t = setup();
    render(<StrictMode>{t.ui}</StrictMode>);
    expect(t.listeners.size).toBe(t.others + 1);
    fireEvent.pointerUp(document.body);
    expect(t.unlockSpy).toHaveBeenCalledTimes(1);
  });

  it('still unlocks when a bubble handler stops propagation (capture)', () => {
    const t = setup();
    render(t.ui);
    const stopper = document.createElement('button');
    stopper.addEventListener('click', (e) => {
      e.stopPropagation();
    });
    document.body.append(stopper);
    fireEvent.click(stopper);
    stopper.remove();
    expect(t.unlockSpy).toHaveBeenCalledTimes(1);
  });
});

describe('toasts through App', () => {
  it('shows the update toast from the injected hook', () => {
    const h = createHarness();
    mount(h, () => ({ ...QUIET, needRefresh: true }));
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
  });
});

describe('App accessibility (axe)', () => {
  async function check(container: HTMLElement) {
    const results = await axe.run(container, {
      // 'region' is off because the two top-layer dialogs sit outside the landmarks by design; e2e checks the page in
      // a real browser. 'color-contrast' can't run in jsdom (no layout or computed colours).
      rules: { region: { enabled: false }, 'color-contrast': { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  }

  it('idle', async () => {
    const h = createHarness();
    const { container } = mount(h);
    await check(container);
  });

  it('running', async () => {
    const h = createHarness();
    const { container } = mount(h);
    act(() => {
      h.services.timer.start(SPEC);
    });
    await check(container);
  });

  it('ringing', async () => {
    const h = createHarness();
    const { container } = mount(h);
    act(() => {
      h.services.timer.start(SPEC);
      h.scheduler.advance(60_000);
    });
    expect(screen.getByTestId('times-up')).toHaveAttribute('open');
    await check(container);
  });

  it('settings open', async () => {
    const h = createHarness();
    const { container } = mount(h);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByTestId('settings-dialog')).toHaveAttribute('open');
    await check(container);
  });
});

describe('focus view', () => {
  const live = () => screen.getByTestId('live-announcer');
  const enter = () => screen.getByRole('button', { name: 'Focus view' });
  const shell = () => screen.getByTestId('app-shell');
  const section = () => document.querySelector('section[aria-labelledby="timer-label"]');

  function setup() {
    const fs = createFakeFullscreen(true);
    const h = createHarness(undefined, { fullscreen: fs });
    mount(h);
    act(() => {
      h.services.timer.start(SPEC);
    });
    return { h, fs };
  }

  it('hides the banner, form and recents in wrappers with hidden, and restores them', () => {
    setup();
    expect(shell()).not.toHaveAttribute('data-focus-view');
    fireEvent.click(enter());
    expect(shell()).toHaveAttribute('data-focus-view', 'on');
    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.queryByRole('form', { name: 'New timer' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Recent' })).toBeNull();
    for (const el of [
      document.querySelector('header'),
      document.querySelector('form[aria-label="New timer"]'),
      document.querySelector('section[aria-labelledby="recents-heading"], [aria-label="Recent"]'),
    ]) {
      expect(el?.closest('[hidden]')).not.toBeNull();
    }
    fireEvent.click(screen.getByTestId('focus-view-leave'));
    expect(shell()).not.toHaveAttribute('data-focus-view');
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'New timer' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Recent' })).toBeInTheDocument();
  });

  it('keeps typed text across entering and leaving', () => {
    setup();
    const bar = () => screen.getByRole('textbox', { name: 'Set a timer' });
    fireEvent.change(bar(), { target: { value: 'tea 4' } });
    fireEvent.click(enter());
    fireEvent.click(screen.getByTestId('focus-view-leave'));
    expect(bar()).toHaveValue('tea 4');
  });

  it('renders the Leave button only in focus view, before main', () => {
    setup();
    expect(screen.queryByTestId('focus-view-leave')).toBeNull();
    fireEvent.click(enter());
    const leave = screen.getByRole('button', { name: 'Leave focus view' });
    expect(
      leave.compareDocumentPosition(screen.getByRole('main')) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('announces once per change, whatever caused it, and nothing on mount', async () => {
    const { h, fs } = setup();
    expect(live().textContent).toBe('');
    fireEvent.click(enter());
    await act(() => fs.settle(true));
    expect(live()).toHaveTextContent('Focus view on');
    fireEvent.click(screen.getByTestId('focus-view-leave'));
    expect(live()).toHaveTextContent('Focus view off');
    act(() => {
      h.services.announce('x');
    });
    fireEvent.click(enter());
    await act(() => fs.settle(true));
    expect(live()).toHaveTextContent('Focus view on');
    act(() => {
      fs.active = false;
      fs.emitChange();
    });
    expect(live()).toHaveTextContent('Focus view off');
  });

  it('moves focus to the timer section on entering and to the button on leaving', () => {
    setup();
    fireEvent.click(enter());
    expect(document.activeElement).toBe(section());
    fireEvent.click(screen.getByTestId('focus-view-leave'));
    expect(document.activeElement).toBe(document.getElementById('focus-view-enter'));
  });

  it('keeps focus on the alert when it rings in focus view and a fullscreen exit ends the view', async () => {
    const { h, fs } = setup();
    fireEvent.click(enter());
    await act(() => fs.settle(true));
    act(() => {
      h.scheduler.advance(60_000);
    });
    const dialog = screen.getByTestId('times-up');
    expect(dialog).toHaveAttribute('open');
    const stop = within(dialog).getByRole('button', { name: /stop/i });
    stop.focus();
    act(() => {
      fs.active = false;
      fs.emitChange();
    });
    expect(h.services.focusView.getSnapshot().on).toBe(false);
    expect(document.activeElement).toBe(stop);
  });

  it("keeps focus view on after Stop on the time's-up alert", () => {
    const { h } = setup();
    fireEvent.click(enter());
    act(() => {
      h.scheduler.advance(60_000);
    });
    fireEvent.click(within(screen.getByTestId('times-up')).getByRole('button', { name: /stop/i }));
    expect(h.services.focusView.getSnapshot().on).toBe(true);
    expect(screen.getByTestId('focus-view-leave')).toBeInTheDocument();
  });

  it('has no axe violations in focus view', async () => {
    const { h } = setup();
    fireEvent.click(enter());
    expect(h.services.focusView.getSnapshot().on).toBe(true);
    const results = await axe.run(document.body, {
      rules: { region: { enabled: false }, 'color-contrast': { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });

  it('has focus view CSS: centred main, dvh height, fixed Leave button, token digits', () => {
    const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
    const app = read('./App.module.css');
    expect(app).toMatch(/\[data-focus-view='on'\][^{]*\{[^}]*min-height: 100dvh/);
    expect(app).toMatch(/\[data-focus-view='on'\] \.main \{[^}]*align-content: center/);
    const leave = read('../components/FocusView/FocusViewLeave.module.css');
    expect(leave).toContain('position: fixed');
    expect(leave).toContain('var(--target-min)');
    expect(read('../components/CountdownBlock/CountdownBlock.module.css')).toContain(
      'font-size: var(--font-size-digits-focus)',
    );
  });
});
