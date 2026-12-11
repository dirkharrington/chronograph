import { act, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';
import { createHarness, type Harness } from '../../test/fakes/services';
import { OFFLINE_READY_MS, Toasts, type PwaStatus } from './Toasts';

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

  it('holds the update toast back while the alarm rings and shows it afterwards', () => {
    const h = createHarness();
    render(ui(h, pwa({ needRefresh: true })));
    act(() => {
      h.services.timer.start({ label: null, durationSeconds: 60 });
      h.scheduler.advance(60_000);
    });
    expect(screen.queryByText('New version ready')).toBeNull();
    act(() => {
      h.services.timer.stop();
    });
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
});
