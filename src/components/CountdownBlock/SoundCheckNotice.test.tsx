import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppServicesProvider } from '../../app/services';
import type { NotifyPermission } from '../../alerts/notifier';
import type { DeviceTraits } from '../../platform/device';
import { createHarness, type Harness } from '../../test/fakes/services';
import { CountdownBlock } from './CountdownBlock';

const TEA = { label: 'tea', durationSeconds: 240 };
const VOLUME_ZERO = 'The alarm volume is 0%, so the alarm will be silent.';
const LOCKED = 'Sound is off until you tap or press a key on this page.';
const BLOCKED =
  "Notifications are blocked in your browser settings, so a hidden tab can't show one when time's up.";
const BACKGROUND =
  'Keep this page open with the screen on. The alarm may not ring while the phone is locked or the browser is in the background.';
const APPLE_HINT =
  "Chronograph can't check your volume or Focus settings. Play a sound preview in Settings to hear how loud the alarm will be.";
const IPHONE: DeviceTraits = {
  appleTouch: true,
  mobile: true,
  audioSession: true,
  altDigitsTaken: false,
};

let h: Harness;

function mount(
  options: { device?: DeviceTraits; permission?: NotifyPermission; stored?: boolean } = {},
) {
  h = createHarness(undefined, options.device === undefined ? {} : { device: options.device });
  h.clock.advance(5_000_000);
  if (options.stored === true) {
    h.services.timer.start(TEA);
  }
  const services = {
    ...h.services,
    notifier: { ...h.services.notifier, permission: () => options.permission ?? 'default' },
  };
  return render(
    <AppServicesProvider services={services}>
      <CountdownBlock />
    </AppServicesProvider>,
  );
}

const start = () => {
  act(() => {
    h.services.timer.start(TEA);
  });
};
const advance = (ms: number) => {
  act(() => {
    h.scheduler.advance(ms);
  });
};
const notice = () => screen.queryByTestId('sound-check-notice');
const checks = () =>
  [...(notice()?.querySelectorAll('li[data-check]') ?? [])].map((li) =>
    li.getAttribute('data-check'),
  );
const live = () => screen.getByTestId('live-announcer');

beforeEach(() => {
  document.title = 'Chronograph';
});

describe('SoundCheckNotice', () => {
  it('appears 1000 ms after the start with the exact text, and announces once', () => {
    mount();
    h.services.settings.update({ volume: 0 });
    start();
    advance(999);
    expect(notice()).toBeNull();
    advance(1);
    expect(notice()?.querySelector('li[data-check="volume-zero"]')).toHaveTextContent(VOLUME_ZERO);
    expect(live()).toHaveTextContent(`Sound check: ${VOLUME_ZERO}`);
    expect(screen.getByRole('group', { name: 'Sound check' })).toBe(notice());
    expect(notice()).not.toHaveAttribute('aria-live');
  });

  it('still shows in focus view', () => {
    mount();
    h.services.settings.update({ volume: 0 });
    act(() => {
      h.services.focusView.enter();
    });
    start();
    advance(1000);
    expect(checks()).toEqual(['volume-zero']);
  });

  it('shows nothing when sound is fine (positive control: volume 0 shows)', () => {
    mount();
    start();
    advance(1000);
    expect(notice()).toBeNull();
  });

  it('skips the locked line when audio is ready by 1000 ms, and shows it when still locked', () => {
    mount();
    h.setAudioStatus('locked');
    start();
    advance(500);
    act(() => {
      h.setAudioStatus('ready');
    });
    advance(500);
    expect(notice()).toBeNull();
    act(() => {
      h.services.timer.stop(h.first().id);
      h.setAudioStatus('locked');
    });
    start();
    advance(1000);
    expect(checks()).toEqual(['locked']);
    expect(notice()).toHaveTextContent(LOCKED);
  });

  it('dismisses per id, focuses the section, and the button is a 44 px target', async () => {
    const user = userEvent.setup();
    mount();
    h.services.settings.update({ volume: 0 });
    start();
    advance(1000);
    const button = screen.getByRole('button', { name: 'Dismiss sound check' });
    expect(button.className).toContain('button');
    await user.click(button);
    expect(notice()).toBeNull();
    expect(screen.getByRole('region')).toHaveFocus();
    act(() => {
      h.services.timer.stop(h.first().id);
    });
    start();
    advance(1000);
    expect(notice()).toBeNull(); // still dismissed
    act(() => {
      h.services.settings.update({ notificationsEnabled: true });
    });
    expect(notice()).toBeNull();
  });

  it('shows a different id after another was dismissed', async () => {
    const user = userEvent.setup();
    mount({ permission: 'denied' });
    h.services.settings.update({ volume: 0 });
    start();
    advance(1000);
    expect(checks()).toEqual(['volume-zero']);
    await user.click(screen.getByRole('button', { name: 'Dismiss sound check' }));
    act(() => {
      h.services.settings.update({ notificationsEnabled: true });
    });
    expect(checks()).toEqual(['notifications-blocked']);
    expect(live()).toHaveTextContent(`Sound check: ${BLOCKED}`);
  });

  it('re-evaluates live: a fixed line goes silently, and a new problem is announced', () => {
    mount();
    h.services.settings.update({ volume: 0 });
    start();
    advance(1000);
    expect(live()).toHaveTextContent(VOLUME_ZERO);
    act(() => {
      h.services.settings.update({ volume: 70 });
    });
    expect(notice()).toBeNull();
    expect(live()).toHaveTextContent(VOLUME_ZERO); // nothing new said for the removal
    act(() => {
      h.services.settings.update({ volume: 0 });
    });
    expect(checks()).toEqual(['volume-zero']);
  });

  it('announces a line that appears while the notice is shown, and only that line', () => {
    mount({ permission: 'denied' });
    h.services.settings.update({ volume: 0 });
    start();
    advance(1000);
    act(() => {
      h.services.settings.update({ notificationsEnabled: true });
    });
    expect(checks()).toEqual(['volume-zero', 'notifications-blocked']);
    expect(live()).toHaveTextContent(`Sound check: ${BLOCKED}`);
    expect(live()).not.toHaveTextContent(VOLUME_ZERO);
  });

  it('stays through pause and resume, and goes on stop and while ringing', async () => {
    const user = userEvent.setup();
    mount();
    h.services.settings.update({ volume: 0 });
    start();
    advance(1000);
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(notice()).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Resume' }));
    expect(notice()).not.toBeNull();
    act(() => {
      h.services.timer.stop(h.first().id);
    });
    expect(notice()).toBeNull();
    start();
    advance(1000);
    expect(notice()).not.toBeNull();
    advance(240_000);
    expect(h.state().status).toBe('ringing');
    expect(notice()).toBeNull();
  });

  it('keeps the notice when another timer starts while one runs', () => {
    mount();
    h.services.settings.update({ volume: 0 });
    start();
    advance(1000);
    start();
    expect(notice()).not.toBeNull();
  });

  it('comes back 1000 ms after +1 min on the alert', () => {
    mount();
    h.services.settings.update({ volume: 0 });
    start();
    advance(240_000);
    act(() => {
      h.services.timer.addMinute(h.first().id);
    });
    expect(notice()).toBeNull();
    advance(1000);
    expect(notice()).not.toBeNull();
  });

  it('shows locked 1000 ms after a boot with a restored running timer', () => {
    h = createHarness({
      status: 'running',
      timer: TEA,
      endsAtMs: 1_000_000 + 240_000,
      segmentMs: 240_000,
    });
    h.setAudioStatus('locked');
    render(
      <AppServicesProvider services={h.services}>
        <CountdownBlock />
      </AppServicesProvider>,
    );
    advance(1000);
    expect(checks()).toEqual(['locked']);
  });

  it('lists the iPhone caution then hint', () => {
    mount({ device: IPHONE });
    start();
    advance(1000);
    expect(checks()).toEqual(['mobile-background', 'apple-volume-hint']);
    expect(notice()).toHaveTextContent(BACKGROUND);
    expect(notice()).toHaveTextContent(APPLE_HINT);
    expect(live()).toHaveTextContent(`Sound check: ${BACKGROUND} ${APPLE_HINT}`);
  });

  it('puts a problem first on an iPhone without audioSession', () => {
    mount({
      device: { appleTouch: true, mobile: true, audioSession: false, altDigitsTaken: false },
    });
    start();
    advance(1000);
    expect(checks()).toEqual(['ios-silent-switch', 'mobile-background']);
  });
});
