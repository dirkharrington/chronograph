import { describe, expect, it } from 'vitest';
import type { DeviceTraits } from '../platform/device';
import {
  SOUND_CHECK_DELAY_MS,
  soundCheck,
  type SoundCheckId,
  type SoundCheckInput,
} from './soundCheck';

const DESKTOP: DeviceTraits = {
  appleTouch: false,
  mobile: false,
  audioSession: false,
  altDigitsTaken: false,
};
const CLEAN: SoundCheckInput = Object.freeze({
  audioStatus: 'ready',
  volume: 70,
  notificationsEnabled: false,
  notifyPermission: 'default',
  device: Object.freeze(DESKTOP),
});

const TEXT: Record<SoundCheckId, string> = {
  unsupported:
    "This browser can't play sound, so the alarm will be silent. The tab title will still flash.",
  locked: 'Sound is off until you tap or press a key on this page.',
  'volume-zero': 'The alarm volume is 0%, so the alarm will be silent.',
  'ios-silent-switch':
    'On this version of iOS the Ring/Silent switch can mute the alarm. Keep the ringer on, or update to iOS 16.4 or later.',
  'mobile-background':
    'Keep this page open with the screen on. The alarm may not ring while the phone is locked or the browser is in the background.',
  'notifications-blocked':
    "Notifications are blocked in your browser settings, so a hidden tab can't show one when time's up.",
  'apple-volume-hint':
    "Chronograph can't check your volume or Focus settings. Play a sound preview in Settings to hear how loud the alarm will be.",
};

const ids = (input: SoundCheckInput): string[] => soundCheck(input).map((i) => i.id);

describe('soundCheck', () => {
  it('finds nothing on a clean desktop', () => {
    expect(soundCheck(CLEAN)).toEqual([]);
  });

  const cases: [SoundCheckId, SoundCheckInput, SoundCheckInput][] = [
    ['unsupported', { ...CLEAN, audioStatus: 'unsupported' }, CLEAN],
    ['locked', { ...CLEAN, audioStatus: 'locked' }, CLEAN],
    ['volume-zero', { ...CLEAN, volume: 0 }, { ...CLEAN, volume: 1 }],
    [
      'ios-silent-switch',
      {
        ...CLEAN,
        device: { appleTouch: true, mobile: true, audioSession: false, altDigitsTaken: false },
      },
      {
        ...CLEAN,
        device: { appleTouch: true, mobile: true, audioSession: true, altDigitsTaken: false },
      },
    ],
    [
      'mobile-background',
      {
        ...CLEAN,
        device: { appleTouch: false, mobile: true, audioSession: false, altDigitsTaken: false },
      },
      CLEAN,
    ],
    [
      'notifications-blocked',
      { ...CLEAN, notificationsEnabled: true, notifyPermission: 'denied' },
      { ...CLEAN, notificationsEnabled: false, notifyPermission: 'denied' },
    ],
    [
      'apple-volume-hint',
      {
        ...CLEAN,
        device: { appleTouch: true, mobile: true, audioSession: true, altDigitsTaken: false },
      },
      {
        ...CLEAN,
        device: { appleTouch: true, mobile: true, audioSession: false, altDigitsTaken: false },
      },
    ],
  ];

  it.each(cases)('%s shows only when its condition holds', (id, on, off) => {
    const found = soundCheck(on).filter((i) => i.id === id);
    expect(found).toHaveLength(1);
    expect(found[0]?.text).toBe(TEXT[id]);
    expect(ids(off)).not.toContain(id);
  });

  it('gives each item the right kind', () => {
    const all = soundCheck({
      ...CLEAN,
      audioStatus: 'locked',
      volume: 0,
      notificationsEnabled: true,
      notifyPermission: 'denied',
      device: { appleTouch: true, mobile: true, audioSession: false, altDigitsTaken: false },
    });
    expect(all.map((i) => i.kind)).toEqual(['problem', 'problem', 'problem', 'caution', 'caution']);
    const hint = soundCheck({
      ...CLEAN,
      device: { appleTouch: true, mobile: true, audioSession: true, altDigitsTaken: false },
    });
    expect(hint.map((i) => [i.id, i.kind])).toEqual([
      ['mobile-background', 'caution'],
      ['apple-volume-hint', 'hint'],
    ]);
  });

  it('lets unsupported suppress the sound problems but not the cautions', () => {
    const found = ids({
      audioStatus: 'unsupported',
      volume: 0,
      notificationsEnabled: true,
      notifyPermission: 'denied',
      device: { appleTouch: true, mobile: true, audioSession: true, altDigitsTaken: false },
    });
    expect(found).toEqual(['unsupported', 'mobile-background', 'notifications-blocked']);
    expect(
      ids({
        ...CLEAN,
        audioStatus: 'unsupported',
        device: { appleTouch: true, mobile: true, audioSession: false, altDigitsTaken: false },
      }),
    ).toEqual(['unsupported', 'mobile-background']);
  });

  it('keeps declaration order with every condition true, and is repeatable', () => {
    const input: SoundCheckInput = Object.freeze({
      audioStatus: 'locked',
      volume: 0,
      notificationsEnabled: true,
      notifyPermission: 'denied',
      device: Object.freeze({
        appleTouch: true,
        mobile: true,
        audioSession: false,
        altDigitsTaken: false,
      }),
    });
    expect(ids(input)).toEqual([
      'locked',
      'volume-zero',
      'ios-silent-switch',
      'mobile-background',
      'notifications-blocked',
    ]);
    expect(soundCheck(input)).toEqual(soundCheck(input));
  });

  it('exports the delay', () => {
    expect(SOUND_CHECK_DELAY_MS).toBe(1000);
  });
});
