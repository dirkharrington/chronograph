import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { createRef, useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Notifier, NotifyPermission } from '../../alerts/notifier';
import { AppServicesProvider } from '../../app/services';
import type { AudioService, AudioStatus } from '../../audio/audioService';
import type { DeviceTraits } from '../../platform/device';
import { createHarness } from '../../test/fakes/services';
import { SettingsDialog } from './SettingsDialog';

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

interface Options {
  permission?: NotifyPermission;
  requestResult?: NotifyPermission;
  status?: AudioStatus;
  device?: DeviceTraits;
  notificationsEnabled?: boolean;
  volume?: number;
}

function setup(options: Options = {}) {
  const h = createHarness(
    undefined,
    options.device === undefined ? {} : { device: options.device },
  );
  if (options.volume !== undefined) h.services.settings.update({ volume: options.volume });
  if (options.notificationsEnabled !== undefined)
    h.services.settings.update({ notificationsEnabled: options.notificationsEnabled });
  const preview = vi.fn(() => Promise.resolve());
  const setVolume = vi.fn();
  const announce = vi.fn();
  let permission = options.permission ?? 'default';
  const request = vi.fn(() => {
    permission = options.requestResult ?? 'granted';
    return Promise.resolve(permission);
  });
  const audio: AudioService = {
    ...h.services.audio,
    getStatus: () => options.status ?? 'ready',
    preview,
    setVolume,
  };
  const notifier: Notifier = { ...h.services.notifier, permission: () => permission, request };
  const services = { ...h.services, audio, notifier };
  const returnRef = createRef<HTMLButtonElement>();
  const onClose = vi.fn();
  function Host() {
    const [open, setOpen] = useState(true);
    return (
      <AppServicesProvider services={services}>
        <button ref={returnRef} type="button" onClick={() => setOpen(true)}>
          Settings
        </button>
        <SettingsDialog
          open={open}
          onClose={() => {
            onClose();
            setOpen(false);
          }}
          returnFocusRef={returnRef}
        />
      </AppServicesProvider>
    );
  }
  const view = render(<Host />);
  // announce goes through the provider's live region; read it from there.
  return { h, preview, setVolume, request, onClose, announce, returnRef, view };
}

async function axeViolations(container: Element) {
  // 'region' is off: the component renders in isolation, so there are no page landmarks to contain it.
  const result = await axe.run(container as HTMLElement, { rules: { region: { enabled: false } } });
  return result.violations;
}

describe('SettingsDialog', () => {
  it('opens as a labelled modal and has no axe violations', async () => {
    const { view } = setup();
    expect(screen.getByRole('dialog', { name: 'Settings' })).toHaveAttribute('open');
    expect(await axeViolations(view.container)).toEqual([]);
  });

  it('stays closed and empty when not open', () => {
    const h = createHarness();
    render(<SettingsDialog open={false} onClose={() => undefined} />, { wrapper: h.Wrapper });
    expect(screen.getByTestId('settings-dialog')).not.toHaveAttribute('open');
    expect(screen.queryByRole('heading', { name: 'Settings' })).toBeNull();
  });

  it('selects a sound, saves it, and previews with the current volume', async () => {
    const { h, preview } = setup();
    const group = screen.getByRole('group', { name: 'Alarm sound' });
    await userEvent.click(within(group).getByRole('radio', { name: 'Beeper' }));
    expect(h.services.settings.getSnapshot().soundId).toBe('beeper');
    const bell = screen.getByRole('button', { name: 'Preview Wood block' });
    expect(bell).toHaveAttribute('title', 'Preview Wood block');
    expect(bell.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    await userEvent.click(bell);
    expect(preview).toHaveBeenCalledTimes(1);
    expect(preview).toHaveBeenCalledWith('wood-block', 70);
  });

  it('puts each bell before its radio choice in DOM and tab order', async () => {
    setup();
    const group = screen.getByRole('group', { name: 'Alarm sound' });
    const rows = within(group).getAllByRole('listitem');
    expect(rows.length).toBeGreaterThan(1);
    for (const row of rows) {
      const bell = within(row).getByRole('button', { name: /^Preview / });
      const radio = within(row).getByRole('radio');
      expect(bell.compareDocumentPosition(radio) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    const first = rows[0]!;
    await userEvent.click(within(first).getByRole('radio'));
    await userEvent.tab({ shift: true });
    expect(within(first).getByRole('button', { name: /^Preview / })).toHaveFocus();
  });

  it('changes the volume, shows it, and applies it to the audio service', () => {
    const { h, setVolume } = setup();
    const range = screen.getByRole('slider', { name: 'Volume' });
    expect(range).toHaveAttribute('aria-valuetext', '70%');
    fireEvent.change(range, { target: { value: '35' } });
    expect(h.services.settings.getSnapshot().volume).toBe(35);
    expect(setVolume).toHaveBeenCalledWith(35);
    expect(screen.getByRole('slider', { name: 'Volume' })).toHaveAttribute('aria-valuetext', '35%');
    expect(screen.getByText('35%')).toBeInTheDocument();
  });

  it('says sound is unavailable and hides the sound controls when audio is unsupported', async () => {
    const { view } = setup({ status: 'unsupported' });
    expect(screen.getByText("Sound isn't available in this browser")).toBeInTheDocument();
    expect(screen.queryByRole('slider')).toBeNull();
    expect(await axeViolations(view.container)).toEqual([]);
  });

  it('turns notifications on through the permission prompt, then off', async () => {
    const { h, request } = setup({ permission: 'default' });
    const sw = screen.getByRole('switch', { name: 'Notify me when time is up' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(sw);
    expect(request).toHaveBeenCalledTimes(1);
    expect(h.services.settings.getSnapshot().notificationsEnabled).toBe(true);
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('switch'));
    expect(h.services.settings.getSnapshot().notificationsEnabled).toBe(false);
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
  });

  it('stays off and explains when the prompt is dismissed or denied', async () => {
    const { h, view } = setup({ permission: 'default', requestResult: 'denied' });
    await userEvent.click(screen.getByRole('switch'));
    expect(h.services.settings.getSnapshot().notificationsEnabled).toBe(false);
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('Blocked in browser settings')).toBeInTheDocument();
    expect(await axeViolations(view.container)).toEqual([]);
  });

  it('shows why when permission was already denied and does not ask again', async () => {
    const { request } = setup({ permission: 'denied' });
    const sw = screen.getByRole('switch');
    expect(sw).toHaveAccessibleDescription('Blocked in browser settings');
    await userEvent.click(sw);
    expect(request).not.toHaveBeenCalled();
    expect(sw).toHaveAttribute('aria-checked', 'false');
  });

  it('says so when notifications are unsupported', async () => {
    const { request } = setup({ permission: 'unsupported' });
    expect(screen.getByText("Notifications aren't available in this browser")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch'));
    expect(request).not.toHaveBeenCalled();
  });

  it('keeps the switch off if the stored setting is on but permission is no longer granted', () => {
    const h = createHarness();
    h.services.settings.update({ notificationsEnabled: true });
    setup({ permission: 'denied' });
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
  });

  it('picks a background by its photo title, or plain', async () => {
    const { h } = setup();
    const group = screen.getByRole('group', { name: 'Background' });
    const radios = within(group).getAllByRole('radio');
    expect(radios).toHaveLength(h.services.manifest.backgrounds.length + 2);
    const first = h.services.manifest.backgrounds[0];
    if (first === undefined) throw new Error('manifest has no background');
    expect(within(group).getByRole('radio', { name: 'Plain' })).toBeChecked();
    await userEvent.click(within(group).getByRole('radio', { name: first.title }));
    expect(h.services.settings.getSnapshot().backgroundId).toBe(first.id);
    for (const img of group.querySelectorAll('img')) expect(img).toHaveAttribute('alt', '');
    await userEvent.click(within(group).getByRole('radio', { name: 'Plain' }));
    expect(h.services.settings.getSnapshot().backgroundId).toBe('plain');
  });

  it('picks a theme', async () => {
    const { h } = setup();
    const group = screen.getByRole('group', { name: 'Theme' });
    expect(within(group).getByRole('radio', { name: 'System' })).toBeChecked();
    await userEvent.click(within(group).getByRole('radio', { name: 'Dark' }));
    expect(h.services.settings.getSnapshot().theme).toBe('dark');
  });

  describe('Rotate (B18)', () => {
    const bgGroup = () => screen.getByRole('group', { name: 'Background' });
    const every = () => screen.getByRole('group', { name: 'Change every' });
    const photos = (h: ReturnType<typeof setup>['h']) => h.services.manifest.backgrounds;
    const MIN = 60_000;

    it('puts a Rotate radio after Plain, and omits it when the manifest has no photos', () => {
      setup();
      const names = within(bgGroup())
        .getAllByRole('radio')
        .map((r) => r.closest('label')?.textContent);
      expect(names.slice(-2)).toEqual(['Plain', 'Rotate']);
      cleanup();
      const h = createHarness();
      const services = { ...h.services, manifest: { ...h.services.manifest, backgrounds: [] } };
      render(
        <AppServicesProvider services={services}>
          <SettingsDialog open onClose={() => undefined} />
        </AppServicesProvider>,
      );
      expect(screen.queryByRole('radio', { name: 'Rotate' })).toBeNull();
      expect(within(bgGroup()).getByRole('radio', { name: 'Plain' })).toBeChecked();
    });

    it('is absent without rotation (positive control: present with one)', async () => {
      const { h } = setup();
      expect(screen.queryByRole('group', { name: 'Change every' })).toBeNull();
      await userEvent.click(screen.getByRole('radio', { name: 'Rotate' }));
      expect(every()).toBeInTheDocument();
      expect(h.services.settings.getSnapshot().rotation).not.toBeNull();
    });

    it('Rotate keeps the photo on screen, checks itself, shows Change every at 15 min and keeps focus', async () => {
      const { h } = setup();
      const x = photos(h)[1];
      if (x === undefined) throw new Error('need two photos');
      h.services.settings.update({ backgroundId: x.id });
      const update = vi.spyOn(h.services.settings, 'update');
      const rotate = screen.getByRole('radio', { name: 'Rotate' });
      await userEvent.click(rotate);
      expect(update).toHaveBeenCalledTimes(1);
      expect(update).toHaveBeenCalledWith({
        rotation: { intervalMinutes: 15, anchorAtMs: h.clock.now(), startBackgroundId: x.id },
      });
      expect(rotate).toBeChecked();
      expect(within(bgGroup()).getByRole('radio', { name: x.title })).not.toBeChecked();
      expect(within(every()).getByRole('radio', { name: '15 min' })).toBeChecked();
      expect(
        within(every())
          .getAllByRole('radio')
          .map((r) => r.closest('label')?.textContent),
      ).toEqual(['5 min', '15 min', '1 hour']);
      expect(every().compareDocumentPosition(screen.getByRole('group', { name: 'Theme' }))).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(bgGroup().compareDocumentPosition(every())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(rotate).toHaveFocus();
    });

    it('from Plain, Rotate starts at the first photo', async () => {
      const { h } = setup();
      await userEvent.click(screen.getByRole('radio', { name: 'Rotate' }));
      expect(h.services.settings.getSnapshot().rotation?.startBackgroundId).toBe(photos(h)[0]?.id);
    });

    it('changing the interval keeps the current photo and counts from now', async () => {
      const { h } = setup();
      const [first, second] = photos(h);
      if (first === undefined || second === undefined) throw new Error('need two photos');
      const t = h.clock.now();
      act(() => {
        h.services.settings.update({
          rotation: { intervalMinutes: 15, anchorAtMs: t, startBackgroundId: first.id },
        });
      });
      h.clock.advance(20 * MIN); // one 15-min step has passed: the second photo is showing
      const five = within(every()).getByRole('radio', { name: '5 min' });
      await userEvent.click(five);
      expect(h.services.settings.getSnapshot().rotation).toEqual({
        intervalMinutes: 5,
        anchorAtMs: t + 20 * MIN,
        startBackgroundId: second.id,
      });
      expect(five).toBeChecked();
      expect(five).toHaveFocus();
    });

    it('picking a photo while rotating stops rotation in one update, settings written before display', async () => {
      const { h } = setup();
      await userEvent.click(screen.getByRole('radio', { name: 'Rotate' }));
      const y = photos(h)[2];
      if (y === undefined) throw new Error('need three photos');
      const update = vi.spyOn(h.services.settings, 'update');
      const setItem = vi.spyOn(h.backend, 'setItem');
      await userEvent.click(within(bgGroup()).getByRole('radio', { name: y.title }));
      expect(update).toHaveBeenCalledTimes(1);
      expect(update).toHaveBeenCalledWith({ backgroundId: y.id, rotation: null });
      expect(setItem.mock.calls.map((c) => c[0])).toEqual([
        'chronograph.settings',
        'chronograph.display',
      ]);
      expect(screen.queryByRole('group', { name: 'Change every' })).toBeNull();
      expect(within(bgGroup()).getByRole('radio', { name: y.title })).toBeChecked();
      expect(screen.getByRole('radio', { name: 'Rotate' })).not.toBeChecked();
    });

    it('picking Plain while rotating also stops it', async () => {
      const { h } = setup();
      await userEvent.click(screen.getByRole('radio', { name: 'Rotate' }));
      await userEvent.click(within(bgGroup()).getByRole('radio', { name: 'Plain' }));
      expect(h.services.settings.getSnapshot()).toMatchObject({
        backgroundId: 'plain',
        rotation: null,
      });
    });

    it('is axe-clean with Rotate checked and Change every visible', async () => {
      const { view } = setup();
      await userEvent.click(screen.getByRole('radio', { name: 'Rotate' }));
      expect(await axeViolations(view.container)).toEqual([]);
    });
  });

  describe('Progress bar (B20)', () => {
    const group = () => screen.getByRole('group', { name: 'Progress bar' });

    it('comes after Theme and before Credits, with Fill up checked by default', () => {
      setup();
      const order = [
        screen.getByRole('group', { name: 'Theme' }),
        group(),
        screen.getByText('Credits'),
      ];
      expect(order[0]?.compareDocumentPosition(order[1] as Node)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(order[1]?.compareDocumentPosition(order[2] as Node)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(
        within(group())
          .getAllByRole('radio')
          .map((r) => r.closest('label')?.textContent),
      ).toEqual(['Fill up', 'Drain down']);
      expect(within(group()).getByRole('radio', { name: 'Fill up' })).toBeChecked();
      expect(within(group()).getByRole('radio', { name: 'Drain down' })).not.toBeChecked();
    });

    it('Drain down updates once, writes only the display key, and checks the radio', async () => {
      const { h } = setup();
      const settingsBefore = h.backend.data.get('chronograph.settings');
      const update = vi.spyOn(h.services.settings, 'update');
      await userEvent.click(within(group()).getByRole('radio', { name: 'Drain down' }));
      expect(update).toHaveBeenCalledTimes(1);
      expect(update).toHaveBeenCalledWith({ progressDirection: 'drain' });
      expect(within(group()).getByRole('radio', { name: 'Drain down' })).toBeChecked();
      expect(JSON.parse(h.backend.data.get('chronograph.display') ?? '{}')).toMatchObject({
        progressDirection: 'drain',
      });
      expect(h.backend.data.get('chronograph.settings')).toBe(settingsBefore);
      // positive control: a Theme click does change the settings string
      await userEvent.click(
        within(screen.getByRole('group', { name: 'Theme' })).getByRole('radio', { name: 'Dark' }),
      );
      expect(h.backend.data.get('chronograph.settings')).not.toBe(settingsBefore);
    });

    it('follows a display storage event while open, and uses the 44 px choice rows', () => {
      const { h } = setup();
      act(() => {
        h.events.emit(
          'chronograph.display',
          JSON.stringify({ version: 1, progressDirection: 'drain', rotation: null }),
        );
      });
      expect(within(group()).getByRole('radio', { name: 'Drain down' })).toBeChecked();
      for (const radio of within(group()).getAllByRole('radio')) {
        expect(radio.closest('label')?.className).toContain('choice');
      }
    });

    it('opens with Drain down checked when the store holds drain', () => {
      const h = createHarness();
      h.services.settings.update({ progressDirection: 'drain' });
      render(<SettingsDialog open onClose={() => undefined} />, { wrapper: h.Wrapper });
      expect(within(group()).getByRole('radio', { name: 'Drain down' })).toBeChecked();
    });
  });

  it('puts Keyboard shortcuts after Presets and before Credits', () => {
    setup();
    const order = [
      screen.getByText('Presets'),
      screen.getByText('Keyboard shortcuts'),
      screen.getByText('Credits'),
    ];
    expect(order[0]?.compareDocumentPosition(order[1] as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(order[1]?.compareDocumentPosition(order[2] as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('lists credits as text with safe source links', async () => {
    const { h, view } = setup();
    await userEvent.click(screen.getByText('Credits'));
    const credits = h.services.manifest.credits;
    expect(credits.length).toBeGreaterThan(0);
    expect(screen.getByText('Figtree')).toBeInTheDocument();
    const links = screen.getAllByRole('link');
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) {
      expect(a).toHaveAttribute('rel', 'noopener noreferrer');
      expect(a).toHaveAttribute('target', '_blank');
      expect(a.getAttribute('href')).toMatch(/^https:\/\//);
    }
    expect(await axeViolations(view.container)).toEqual([]);
  });

  it('drops source links that are not https', () => {
    const h = createHarness();
    const manifest = {
      ...h.services.manifest,
      credits: [
        { title: 'Good', author: 'A', sourceUrl: 'https://example.org/x', licence: 'CC0-1.0' },
        { title: 'Bad', author: 'B', sourceUrl: 'ftp://example.org/x', licence: 'CC0-1.0' },
        { title: '<b>None</b>', author: 'C', sourceUrl: null, licence: 'CC0-1.0' },
      ],
    };
    render(
      <AppServicesProvider services={{ ...h.services, manifest }}>
        <SettingsDialog open onClose={() => undefined} />
      </AppServicesProvider>,
    );
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByText('<b>None</b>')).toBeInTheDocument();
  });

  it('closes with the Close button and returns focus to the Settings button', async () => {
    const { onClose, returnRef } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
    expect(screen.getByTestId('settings-dialog')).not.toHaveAttribute('open');
    expect(returnRef.current).toHaveFocus();
  });

  it('closes on Esc (the native close event) and still works without a return ref', () => {
    const { onClose, returnRef } = setup();
    act(() => {
      screen.getByTestId('settings-dialog').dispatchEvent(new Event('close'));
    });
    expect(onClose).toHaveBeenCalled();
    expect(returnRef.current).toHaveFocus();
    const h = createHarness();
    const onClose2 = vi.fn();
    render(<SettingsDialog open onClose={onClose2} />, { wrapper: h.Wrapper });
    act(() => {
      screen.getAllByTestId('settings-dialog')[1]?.dispatchEvent(new Event('close'));
    });
    expect(onClose2).toHaveBeenCalled();
  });
});

describe('Sound check in settings', () => {
  const block = () => screen.getByTestId('settings-sound-check');
  const BELL = 'The bell next to each sound plays it at this volume, the same way the alarm will.';

  it('sits in the Alarm sound group after Volume and lists volume 0', () => {
    setup({ volume: 0 });
    const group = screen.getByRole('group', { name: 'Alarm sound' });
    expect(group).toContainElement(block());
    const slider = screen.getByRole('slider', { name: 'Volume' });
    expect(slider.compareDocumentPosition(block()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(block().querySelector('li[data-check="volume-zero"]')).toHaveTextContent(
      'The alarm volume is 0%, so the alarm will be silent.',
    );
    expect(slider).toHaveAttribute('aria-valuetext', '0%, alarm silent');
    expect(screen.getByRole('list', { name: 'Sound check' })).toBeInTheDocument();
  });

  it('says nothing is wrong at volume 70 on desktop, with the bell sentence', () => {
    setup({ volume: 70 });
    expect(block()).toHaveTextContent('Nothing found that would keep the alarm silent.');
    expect(block()).toHaveTextContent(BELL);
    expect(screen.getByRole('slider', { name: 'Volume' })).toHaveAttribute('aria-valuetext', '70%');
  });

  it('with unsupported audio keeps the existing note, and only a mobile caution', () => {
    const view = setup({ status: 'unsupported' });
    expect(screen.getByText("Sound isn't available in this browser")).toBeInTheDocument();
    expect(screen.queryByTestId('settings-sound-check')).toBeNull();
    view.view.unmount();
    cleanup();
    setup({
      status: 'unsupported',
      device: { appleTouch: false, mobile: true, audioSession: false, altDigitsTaken: false },
    });
    expect(block().querySelector('li[data-check="unsupported"]')).toBeNull();
    expect(block().querySelectorAll('li')).toHaveLength(1);
    expect(block().querySelector('li[data-check="mobile-background"]')).not.toBeNull();
    expect(block()).not.toHaveTextContent('The bell next to each sound');
  });

  it('leaves blocked notifications to the notifications row', () => {
    setup({ permission: 'denied', notificationsEnabled: true });
    expect(block().querySelector('li[data-check="notifications-blocked"]')).toBeNull();
    expect(block()).toHaveTextContent('Nothing found');
  });

  it('is not a live region', () => {
    setup({
      volume: 0,
      device: { appleTouch: true, mobile: true, audioSession: true, altDigitsTaken: false },
    });
    expect(block().querySelector('[aria-live], [role="status"], [role="alert"]')).toBeNull();
    expect(block().closest('[aria-live]')).toBeNull();
    expect(block().querySelectorAll('li')).toHaveLength(3);
  });
});
