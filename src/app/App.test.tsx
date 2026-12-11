import { act, fireEvent, render, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { TimerState } from '../domain/timerMachine';
import { createHarness, type Harness } from '../test/fakes/services';
import type { PwaStatus } from '../components/Toasts/Toasts';
import { App } from './App';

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
    expect(within(main).getAllByRole('list')[0]).toBeInTheDocument(); // PresetChips ul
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

describe('audio unlock', () => {
  function withAudio(h: Harness, unlock: () => Promise<void>) {
    const spy = vi.fn(unlock);
    return {
      spy,
      services: { ...h.services, audio: { ...h.services.audio, unlock: spy } },
    };
  }

  it.each(['pointerdown', 'keydown'] as const)('unlocks once on the first %s, then listens no more', async (name) => {
    const h = createHarness();
    const { spy, services } = withAudio(h, () => Promise.resolve());
    const { AppServicesProvider } = await import('./services');
    render(
      <AppServicesProvider services={services}>
        <App usePwa={useQuiet} />
      </AppServicesProvider>,
    );
    expect(spy).not.toHaveBeenCalled();
    // Shift is not a printable key, so the shortcut hook ignores it.
    const gesture = () => (name === 'keydown' ? fireEvent.keyDown(document.body, { key: 'Shift' }) : fireEvent.pointerDown(document.body));
    gesture();
    fireEvent.pointerDown(document.body);
    fireEvent.keyDown(document.body, { key: 'Shift' });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('survives a rejected unlock', async () => {
    const h = createHarness();
    const { spy, services } = withAudio(h, () => Promise.reject(new Error('blocked')));
    const { AppServicesProvider } = await import('./services');
    render(
      <AppServicesProvider services={services}>
        <App usePwa={useQuiet} />
      </AppServicesProvider>,
    );
    fireEvent.pointerDown(document.body);
    await Promise.resolve();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('removes its listeners on unmount', async () => {
    const h = createHarness();
    const { spy, services } = withAudio(h, () => Promise.resolve());
    const { AppServicesProvider } = await import('./services');
    const view = render(
      <AppServicesProvider services={services}>
        <App usePwa={useQuiet} />
      </AppServicesProvider>,
    );
    view.unmount();
    fireEvent.pointerDown(document.body);
    expect(spy).not.toHaveBeenCalled();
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
      // jsdom has no layout: 'region' judges whole pages and the dialogs live outside landmarks by design
      // (they are top-layer modals); e2e covers it in a real browser. 'color-contrast' can't run in jsdom.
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
