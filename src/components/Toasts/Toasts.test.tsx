import { act, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';
import { AppServicesProvider } from '../../app/services';
import { activeKey } from '../../storage/keys';
import { createAppStorage } from '../../storage/appStorage';
import { createTimerController } from '../../timer/timerController';
import { createFakeUuids } from '../../test/fakes/fakeIds';
import { FakeClock } from '../../test/fakes/fakeClock';
import { FakeBackend, FakeStorageEvents } from '../../test/fakes/fakeStorage';
import { FakeVisibility } from '../../test/fakes/fakeVisibility';
import { ManualScheduler } from '../../test/fakes/manualScheduler';
import { createHarness, type Harness } from '../../test/fakes/services';
import { OFFLINE_READY_MS, TIMERS_FULL_TEXT, Toasts, type PwaStatus } from './Toasts';

function pwa(over: Partial<PwaStatus> = {}): PwaStatus {
  return {
    offlineReady: false,
    needRefresh: false,
    update: () => Promise.resolve(),
    dismiss: () => undefined,
    ...over,
  };
}

function ui(h: Harness, status: PwaStatus) {
  return (
    <h.Wrapper>
      <Toasts pwa={status} />
    </h.Wrapper>
  );
}

describe('Toasts', () => {
  it('keeps an empty role=status region mounted when there is nothing to say', () => {
    render(ui(createHarness(), pwa()));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('shows "Ready to work offline" and hides it after 6 s, once', () => {
    const h = createHarness();
    const status = pwa({ offlineReady: true });
    const { rerender } = render(ui(h, status));
    expect(screen.getByText('Ready to work offline')).toBeInTheDocument();
    act(() => {
      h.scheduler.advance(OFFLINE_READY_MS - 1);
    });
    expect(screen.getByText('Ready to work offline')).toBeInTheDocument();
    act(() => {
      h.scheduler.advance(1);
    });
    expect(screen.queryByText('Ready to work offline')).toBeNull();
    rerender(ui(h, pwa({ offlineReady: true })));
    expect(screen.queryByText('Ready to work offline')).toBeNull();
    expect(h.scheduler.pendingCount).toBe(0);
  });

  it('clears the pending hide timer on unmount', () => {
    const h = createHarness();
    const view = render(ui(h, pwa({ offlineReady: true })));
    view.unmount();
    expect(h.scheduler.pendingCount).toBe(0);
  });

  it('shows the update toast; Reload updates and Dismiss dismisses', () => {
    const h = createHarness();
    const update = vi.fn(() => Promise.resolve());
    const dismiss = vi.fn();
    render(ui(h, pwa({ needRefresh: true, update, dismiss })));
    expect(screen.getByText('New version ready')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(update).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  const SPEC = { label: 'tea', durationSeconds: 60 };

  it('shows the update toast only while idle: not running, paused or ringing', () => {
    const h = createHarness();
    render(ui(h, pwa({ needRefresh: true })));
    expect(screen.getByText('New version ready')).toBeInTheDocument();
    act(() => {
      h.services.timer.start(SPEC);
    });
    expect(screen.queryByText('New version ready')).toBeNull();
    act(() => {
      h.services.timer.pause(h.first().id);
    });
    expect(screen.queryByText('New version ready')).toBeNull();
    act(() => {
      h.services.timer.resume(h.first().id);
      h.scheduler.advance(60_000);
    });
    expect(screen.queryByText('New version ready')).toBeNull();
  });

  it('shows the update toast again after stop, without a new needRefresh edge', () => {
    const h = createHarness();
    render(ui(h, pwa({ needRefresh: true })));
    act(() => {
      h.services.timer.start(SPEC);
    });
    expect(screen.queryByText('New version ready')).toBeNull();
    act(() => {
      h.services.timer.stop(h.first().id);
    });
    expect(screen.getByText('New version ready')).toBeInTheDocument();
  });

  it('shows the update toast while idle with a missed note', () => {
    // The shared harness boots at a clock too early for a "missed" restore (needs more than 60 min), so build the timer here.
    const h = createHarness();
    const clock = new FakeClock(10_000_000);
    const backend = new FakeBackend();
    const storage = createAppStorage({
      getBackend: () => backend,
      events: new FakeStorageEvents(),
    });
    storage.write(activeKey, {
      status: 'running',
      timer: SPEC,
      endsAtMs: 1_000_000,
      segmentMs: 60_000,
    });
    const timer = createTimerController({
      clock,
      scheduler: new ManualScheduler(clock),
      visibility: new FakeVisibility(),
      storage,
      newId: createFakeUuids(),
      onRingingChange: () => undefined,
    });
    render(
      <AppServicesProvider services={{ ...h.services, timer }}>
        <Toasts pwa={pwa({ needRefresh: true })} />
      </AppServicesProvider>,
    );
    expect(timer.getSnapshot().missed).toHaveLength(1);
    expect(screen.getByText('New version ready')).toBeInTheDocument();
  });

  it('has no axe violations with both toasts', async () => {
    const h = createHarness();
    const { container } = render(ui(h, pwa({ offlineReady: true, needRefresh: true })));
    const results = await axe.run(container, {
      // A fragment has no page landmarks; the 'region' rule judges whole pages (App's axe test and e2e cover it).
      rules: { region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });

  describe('toast-timers-full (B16i)', () => {
    const SPEC = { label: 'soup', durationSeconds: 60 };
    /** Four timers set, then one start refused per call (the clock moves past the repeat window each time). */
    function full() {
      const h = createHarness(undefined, { capacity: 4 });
      for (const label of ['a', 'b', 'c', 'd']) {
        act(() => {
          h.services.timer.start({ label, durationSeconds: 600 });
          h.scheduler.advance(1100);
        });
      }
      const refuse = (): void => {
        act(() => {
          expect(h.services.timer.start(SPEC)).toEqual({ status: 'full' });
          h.scheduler.advance(1100);
        });
      };
      return { h, refuse };
    }

    it('appears after a refusal with the text and a 44 px Dismiss named "Dismiss timers message"', () => {
      const { h, refuse } = full();
      render(ui(h, pwa()));
      expect(screen.queryByTestId('toast-timers-full')).toBeNull();
      refuse();
      const toast = screen.getByTestId('toast-timers-full');
      expect(toast).toHaveTextContent(TIMERS_FULL_TEXT);
      expect(TIMERS_FULL_TEXT).toBe('4 timers are going. Stop one to start another.');
      const button = screen.getByRole('button', { name: 'Dismiss timers message' });
      expect(button).toHaveTextContent('Dismiss');
      expect(button.className).toContain('secondary');
    });

    it('mounts its text once per refusal, not per render or per stopped timer (positive control: a second refusal mounts it again)', () => {
      const { h, refuse } = full();
      const view = render(ui(h, pwa()));
      const region = screen.getByTestId('toasts');
      const observer = new MutationObserver(() => undefined);
      observer.observe(region, { childList: true, subtree: true });
      const textMounts = (): number =>
        observer
          .takeRecords()
          .flatMap((r) => [...r.addedNodes])
          .filter((n) => n.textContent?.includes(TIMERS_FULL_TEXT)).length;
      refuse();
      expect(textMounts()).toBe(1);
      // Re-renders: a prop change and many display ticks add nothing.
      view.rerender(ui(h, pwa({ offlineReady: false })));
      act(() => {
        h.scheduler.advance(5000);
      });
      expect(textMounts()).toBe(0);
      // Positive control: the observer does see a new refusal.
      refuse();
      expect(textMounts()).toBe(1);
      // A timer lost (stopped) hides the toast and mounts nothing.
      act(() => {
        h.services.timer.stop(h.services.timer.getSnapshot().timers[0]!.id);
      });
      expect(textMounts()).toBe(0);
      observer.disconnect();
    });

    it('Dismiss hides it; a later refusal shows it again', () => {
      const { h, refuse } = full();
      render(ui(h, pwa()));
      refuse();
      fireEvent.click(screen.getByRole('button', { name: 'Dismiss timers message' }));
      expect(screen.queryByTestId('toast-timers-full')).toBeNull();
      refuse();
      expect(screen.getByTestId('toast-timers-full')).toBeInTheDocument();
    });

    it('hides when a timer stops, and does not return when the list fills again without a refusal', () => {
      const { h, refuse } = full();
      render(ui(h, pwa()));
      refuse();
      expect(screen.getByTestId('toast-timers-full')).toBeInTheDocument();
      act(() => {
        h.services.timer.stop(h.services.timer.getSnapshot().timers[0]!.id);
      });
      expect(screen.queryByTestId('toast-timers-full')).toBeNull();
      act(() => {
        h.services.timer.start(SPEC);
      });
      expect(h.services.timer.getSnapshot().timers).toHaveLength(4);
      expect(screen.queryByTestId('toast-timers-full')).toBeNull();
    });

    it('has no axe violations', async () => {
      const { h, refuse } = full();
      const { container } = render(ui(h, pwa()));
      refuse();
      const results = await axe.run(container, { rules: { region: { enabled: false } } });
      expect(results.violations).toEqual([]);
    });
  });
});
