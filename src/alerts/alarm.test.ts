/* eslint-disable @typescript-eslint/unbound-method -- store and controller methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type Settings } from '../settings/settingsStore';
import type { AudioService } from '../audio/audioService';
import { createAlarm } from './alarm';
import type { Notifier } from './notifier';
import type { TitleFlasher } from './titleFlasher';

function setup(opts: { visible?: boolean; settings?: Partial<Settings> } = {}) {
  const startLoop = vi.fn<AudioService['startLoop']>(() => Promise.resolve());
  const audio = { startLoop, stop: vi.fn() } as unknown as AudioService;
  const notifier = { show: vi.fn(), close: vi.fn() } as unknown as Notifier & {
    show: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
  };
  const titleFlasher = { start: vi.fn(), stop: vi.fn(), setBase: vi.fn() } satisfies TitleFlasher;
  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    soundId: 'beeper',
    volume: 40,
    ...opts.settings,
  };
  const alarm = createAlarm({
    audio,
    notifier,
    titleFlasher,
    visibility: { isVisible: () => opts.visible ?? true, onWake: () => () => undefined },
    getSettings: () => settings,
  });
  return { alarm, audio, startLoop, notifier, titleFlasher };
}

describe('createAlarm', () => {
  it('rings audio with the current sound and volume and flashes the title with a display label', () => {
    const { alarm, startLoop, titleFlasher, notifier } = setup();
    alarm.ring({ label: 'tea\u202E', durationSeconds: 60 });
    expect(startLoop).toHaveBeenCalledWith('beeper', 40);
    expect(titleFlasher.start).toHaveBeenCalledWith('tea');
    expect(notifier.show).not.toHaveBeenCalled(); // visible
  });

  it('notifies when hidden and enabled, with the display label as body', () => {
    const { alarm, notifier } = setup({ visible: false, settings: { notificationsEnabled: true } });
    alarm.ring({ label: 'x'.repeat(60), durationSeconds: 60 });
    expect(notifier.show).toHaveBeenCalledWith("Time's up", `${'x'.repeat(39)}…`);
  });

  it('uses the formatted duration when there is no label', () => {
    const { alarm, notifier } = setup({ visible: false, settings: { notificationsEnabled: true } });
    alarm.ring({ label: null, durationSeconds: 90 });
    expect(notifier.show).toHaveBeenCalledWith("Time's up", '1 min 30 s');
  });

  it('does not notify when hidden but disabled', () => {
    const { alarm, notifier } = setup({ visible: false });
    alarm.ring({ label: null, durationSeconds: 60 });
    expect(notifier.show).not.toHaveBeenCalled();
  });

  it('keeps the other channels going when audio throws or rejects', () => {
    const a = setup({ visible: false, settings: { notificationsEnabled: true } });
    a.startLoop.mockImplementation(() => {
      throw new Error('boom');
    });
    a.alarm.ring({ label: 'a', durationSeconds: 60 });
    expect(a.titleFlasher.start).toHaveBeenCalled();
    expect(a.notifier.show).toHaveBeenCalled();

    const b = setup();
    b.startLoop.mockImplementation(() => Promise.reject(new Error('nope')));
    expect(() => b.alarm.ring({ label: 'a', durationSeconds: 60 })).not.toThrow();
    expect(b.titleFlasher.start).toHaveBeenCalled();
  });

  it('keeps the other channels going when the title flasher or notifier throws', () => {
    const a = setup({ visible: false, settings: { notificationsEnabled: true } });
    a.titleFlasher.start.mockImplementation(() => {
      throw new Error('title');
    });
    a.alarm.ring({ label: null, durationSeconds: 60 });
    expect(a.startLoop).toHaveBeenCalled();
    expect(a.notifier.show).toHaveBeenCalled();

    const b = setup({ visible: false, settings: { notificationsEnabled: true } });
    b.notifier.show.mockImplementation(() => {
      throw new Error('notify');
    });
    expect(() => b.alarm.ring({ label: null, durationSeconds: 60 })).not.toThrow();
    expect(b.startLoop).toHaveBeenCalled();
    expect(b.titleFlasher.start).toHaveBeenCalled();
  });

  it('silence stops all three channels, each independently', () => {
    const { alarm, audio, titleFlasher, notifier } = setup();
    alarm.silence();
    expect(audio.stop).toHaveBeenCalled();
    expect(titleFlasher.stop).toHaveBeenCalled();
    expect(notifier.close).toHaveBeenCalled();

    const a = setup();
    (a.audio.stop as ReturnType<typeof vi.fn>).mockImplementation(() => {
      throw new Error('a');
    });
    a.titleFlasher.stop.mockImplementation(() => {
      throw new Error('t');
    });
    expect(() => a.alarm.silence()).not.toThrow();
    expect(a.notifier.close).toHaveBeenCalled();
  });
});
