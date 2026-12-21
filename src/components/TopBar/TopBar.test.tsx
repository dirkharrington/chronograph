import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHarness } from '../../test/fakes/services';
import { TopBar } from './TopBar';

function setOnline(value: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TopBar', () => {
  it('has a Focus view button before Settings that turns focus view on', async () => {
    setOnline(true);
    const h = createHarness();
    render(<TopBar onOpenSettings={() => undefined} />, { wrapper: h.Wrapper });
    const button = screen.getByRole('button', { name: 'Focus view' });
    expect(button).toHaveAttribute('id', 'focus-view-enter');
    expect(button).toHaveAttribute('data-testid', 'focus-view-enter');
    expect(button).toHaveAttribute('title', 'Focus view (Alt+Shift+F)');
    expect(button).toHaveAttribute('aria-keyshortcuts', 'Alt+Shift+F');
    const icon = button.querySelector('svg');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toHaveAttribute('focusable', 'false');
    expect(icon?.querySelector('title')).toBeNull();
    const settings = screen.getByRole('button', { name: 'Settings' });
    expect(
      button.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(h.services.focusView.getSnapshot().on).toBe(false);
    await userEvent.click(button);
    expect(h.services.focusView.getSnapshot().on).toBe(true);
  });

  it('is a banner with the app name as text and a Settings dialog button', async () => {
    setOnline(true);
    const h = createHarness();
    const onOpen = vi.fn();
    const ref = createRef<HTMLButtonElement>();
    render(<TopBar onOpenSettings={onOpen} settingsButtonRef={ref} />, { wrapper: h.Wrapper });
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByText('Chronograph')).toBeInTheDocument();
    expect(screen.queryByRole('heading')).toBeNull();
    const button = screen.getByRole('button', { name: 'Settings' });
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(ref.current).toBe(button);
    expect(button).toHaveAttribute('title', 'Settings');
    const icon = button.querySelector('svg');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toHaveAttribute('focusable', 'false');
    expect(button).toHaveTextContent('Settings');
    await userEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('shows no chips when online with working storage', () => {
    setOnline(true);
    const h = createHarness();
    render(<TopBar onOpenSettings={() => undefined} />, { wrapper: h.Wrapper });
    expect(screen.queryByTestId('status-offline')).toBeNull();
    expect(screen.queryByTestId('status-storage')).toBeNull();
  });

  it('shows the Offline chip and follows the online/offline events', () => {
    setOnline(false);
    const h = createHarness();
    render(<TopBar onOpenSettings={() => undefined} />, { wrapper: h.Wrapper });
    expect(screen.getByTestId('status-offline')).toHaveTextContent(
      'Offline · everything still works',
    );
    setOnline(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.queryByTestId('status-offline')).toBeNull();
  });

  it('shows Not saving with its explanation once storage becomes unavailable', () => {
    setOnline(true);
    const h = createHarness();
    render(<TopBar onOpenSettings={() => undefined} />, { wrapper: h.Wrapper });
    expect(screen.queryByTestId('status-storage')).toBeNull();
    act(() => {
      h.backend.failWrites = true;
      h.services.settings.update({ volume: 30 });
    });
    const chip = screen.getByTestId('status-storage');
    expect(chip).toHaveTextContent('Not saving');
    expect(chip).toHaveAccessibleDescription(
      "Recent timers and settings won't be kept after you close this tab",
    );
    expect(chip).toHaveAttribute('title', expect.stringContaining('after you close this tab'));
  });

  it('shows Not saving with the newer-version text only while a newer version owns the timers (positive control: the unavailable-storage test above)', () => {
    setOnline(true);
    const h = createHarness();
    render(<TopBar onOpenSettings={() => undefined} />, { wrapper: h.Wrapper });
    expect(screen.queryByTestId('status-storage')).toBeNull();
    act(() => {
      h.backend.data.set('chronograph.timers', JSON.stringify({ version: 2, items: [] }));
      h.services.timer.start({ label: 'tea', durationSeconds: 60 });
    });
    const chip = screen.getByTestId('status-storage');
    expect(chip).toHaveTextContent('Not saving');
    expect(chip).toHaveAccessibleDescription(
      "A newer version of Chronograph is open in another tab. Timers here aren't saved.",
    );
  });

  it('has no axe violations with both chips shown', async () => {
    setOnline(false);
    const h = createHarness();
    const { container } = render(
      <h.Wrapper>
        <TopBar onOpenSettings={() => undefined} />
      </h.Wrapper>,
    );
    act(() => {
      h.backend.failWrites = true;
      h.services.settings.update({ volume: 30 });
    });
    expect(screen.getByTestId('status-storage')).toBeInTheDocument();
    const results = await axe.run(container, {
      // A fragment under test has no page landmarks; the 'region' rule judges whole pages (e2e covers that).
      rules: { region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
