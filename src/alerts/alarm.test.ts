/* eslint-disable @typescript-eslint/unbound-method -- store and controller methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type Settings } from '../settings/settingsStore';
import type { AudioService } from '../audio/audioService';
import { createAlarm, type RingingTimer } from './alarm';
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
  let visible = opts.visible ?? true;
  const alarm = createAlarm({
    audio,
    notifier,
    titleFlasher,
    visibility: { isVisible: () => visible, onWake: () => () => undefined },
    getSettings: () => settings,
  });
  return {
    setVisible: (v: boolean) => (visible = v),
    alarm,
    audio,
    startLoop,
    notifier,
    titleFlasher,
  };
}

const item = (id: string, label: string | null, durationSeconds = 60): RingingTimer => ({
  id,
  timer: { label, durationSeconds },
});
const tea = item('a', 'tea');
const rice = item('b', 'rice');
const egg = item('c', 'egg');
const HIDDEN = { visible: false, settings: { notificationsEnabled: true } } as const;

describe('createAlarm.update', () => {
  it('(1) [] to [tea]: one loop with the current sound and volume, the title, one notification when hidden', () => {
    const { alarm, startLoop, titleFlasher, notifier } = setup(HIDDEN);
    alarm.update([item('a', 'tea\u202E')]);
    expect(startLoop).toHaveBeenCalledTimes(1);
    expect(startLoop).toHaveBeenCalledWith('beeper', 40);
    expect(titleFlasher.start).toHaveBeenCalledWith('tea');
    expect(notifier.show).toHaveBeenCalledTimes(1);
    expect(notifier.show).toHaveBeenCalledWith("Time's up", 'tea');
  });

  it('(1) shows nothing when visible or when notifications are off, and names an unlabelled timer by duration', () => {
    const a = setup();
    a.alarm.update([tea]);
    expect(a.notifier.show).not.toHaveBeenCalled();
    const b = setup({ visible: false });
    b.alarm.update([tea]);
    expect(b.notifier.show).not.toHaveBeenCalled();
    const c = setup(HIDDEN);
    c.alarm.update([item('a', null, 90)]);
    expect(c.notifier.show).toHaveBeenCalledWith("Time's up", '1 min 30 s');
    expect(c.titleFlasher.start).toHaveBeenCalledWith(null);
  });

  it('(2) a join keeps the loop, flashes "2 timers" and shows again with both names', () => {
    const { alarm, startLoop, audio, titleFlasher, notifier } = setup(HIDDEN);
    alarm.update([tea]);
    expect(startLoop).toHaveBeenCalledTimes(1); // positive control: the first ring did start the loop
    alarm.update([tea, rice]);
    expect(startLoop).toHaveBeenCalledTimes(1);
    expect(audio.stop).not.toHaveBeenCalled();
    expect(titleFlasher.start).toHaveBeenLastCalledWith('2 timers');
    expect(notifier.show).toHaveBeenCalledTimes(2);
    expect(notifier.show).toHaveBeenLastCalledWith("Time's up", 'tea, rice');
  });

  it('(2) a leave while hidden shows the remaining names without touching audio', () => {
    const { alarm, startLoop, audio, notifier } = setup(HIDDEN);
    alarm.update([tea, rice]);
    notifier.show.mockClear();
    alarm.update([rice]);
    expect(startLoop).toHaveBeenCalledTimes(1);
    expect(audio.stop).not.toHaveBeenCalled();
    expect(notifier.show).toHaveBeenCalledTimes(1);
    expect(notifier.show).toHaveBeenCalledWith("Time's up", 'rice');
    expect(notifier.close).not.toHaveBeenCalled();
  });

  it('(2) a leave while visible closes the notification and shows nothing', () => {
    const { alarm, notifier, setVisible } = setup(HIDDEN);
    alarm.update([tea, rice]);
    notifier.show.mockClear();
    setVisible(true);
    alarm.update([rice]);
    expect(notifier.close).toHaveBeenCalledTimes(1);
    expect(notifier.show).not.toHaveBeenCalled();
  });

  it('(3) one left and one joined in the same update shows once with the new list', () => {
    const { alarm, notifier } = setup(HIDDEN);
    alarm.update([tea, rice]);
    notifier.show.mockClear();
    alarm.update([rice, egg]);
    expect(notifier.show).toHaveBeenCalledTimes(1);
    expect(notifier.show).toHaveBeenCalledWith("Time's up", 'rice, egg');
    expect(notifier.close).not.toHaveBeenCalled();
  });

  it('a join while visible shows nothing and closes nothing', () => {
    const { alarm, notifier } = setup();
    alarm.update([tea]);
    alarm.update([tea, rice]);
    expect(notifier.show).not.toHaveBeenCalled();
    expect(notifier.close).not.toHaveBeenCalled();
  });

  it('a changed spec with the same ids refreshes the title only', () => {
    const { alarm, titleFlasher, notifier } = setup(HIDDEN);
    alarm.update([tea]);
    notifier.show.mockClear();
    alarm.update([item('a', 'green tea')]);
    expect(titleFlasher.start).toHaveBeenLastCalledWith('green tea');
    expect(notifier.show).not.toHaveBeenCalled();
    expect(notifier.close).not.toHaveBeenCalled();
  });

  it('(4) to [] stops audio, title and notification once; [] to [] calls nothing', () => {
    const { alarm, audio, titleFlasher, notifier, startLoop } = setup(HIDDEN);
    alarm.update([]);
    expect(audio.stop).not.toHaveBeenCalled();
    expect(titleFlasher.stop).not.toHaveBeenCalled();
    expect(notifier.close).not.toHaveBeenCalled();
    expect(startLoop).not.toHaveBeenCalled();
    alarm.update([tea, rice]);
    alarm.update([]);
    expect(audio.stop).toHaveBeenCalledTimes(1);
    expect(titleFlasher.stop).toHaveBeenCalledTimes(1);
    expect(notifier.close).toHaveBeenCalledTimes(1);
    alarm.update([]);
    expect(audio.stop).toHaveBeenCalledTimes(1);
    alarm.update([tea]);
    expect(startLoop).toHaveBeenCalledTimes(2);
  });

  it('(5) a channel that throws or rejects leaves the others working', () => {
    const a = setup(HIDDEN);
    a.startLoop.mockImplementation(() => {
      throw new Error('boom');
    });
    a.alarm.update([tea]);
    expect(a.titleFlasher.start).toHaveBeenCalled();
    expect(a.notifier.show).toHaveBeenCalled();

    const b = setup();
    b.startLoop.mockImplementation(() => Promise.reject(new Error('nope')));
    expect(() => b.alarm.update([tea])).not.toThrow();
    expect(b.titleFlasher.start).toHaveBeenCalled();

    const c = setup(HIDDEN);
    c.titleFlasher.start.mockImplementation(() => {
      throw new Error('title');
    });
    c.alarm.update([tea]);
    expect(c.startLoop).toHaveBeenCalled();
    expect(c.notifier.show).toHaveBeenCalled();

    const d = setup(HIDDEN);
    d.notifier.show.mockImplementation(() => {
      throw new Error('notify');
    });
    expect(() => d.alarm.update([tea])).not.toThrow();
    expect(d.startLoop).toHaveBeenCalled();
    expect(d.titleFlasher.start).toHaveBeenCalled();
  });

  it('(5) stopping keeps each channel independent', () => {
    const a = setup();
    a.alarm.update([tea]);
    (a.audio.stop as ReturnType<typeof vi.fn>).mockImplementation(() => {
      throw new Error('a');
    });
    a.titleFlasher.stop.mockImplementation(() => {
      throw new Error('t');
    });
    expect(() => a.alarm.update([])).not.toThrow();
    expect(a.notifier.close).toHaveBeenCalled();
  });
});
