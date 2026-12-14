import type { NotifyPermission } from '../alerts/notifier';
import type { DeviceTraits } from '../platform/device';
import type { AudioStatus } from './audioService';

export type SoundCheckId =
  | 'unsupported'
  | 'locked'
  | 'volume-zero'
  | 'ios-silent-switch'
  | 'mobile-background'
  | 'notifications-blocked'
  | 'apple-volume-hint';
export type SoundCheckKind = 'problem' | 'caution' | 'hint';
export interface SoundCheckItem {
  readonly id: SoundCheckId;
  readonly kind: SoundCheckKind;
  readonly text: string;
}
export interface SoundCheckInput {
  readonly audioStatus: AudioStatus;
  readonly volume: number;
  readonly notificationsEnabled: boolean;
  readonly notifyPermission: NotifyPermission;
  readonly device: DeviceTraits;
}

/** Delay after a timer starts before the notice is evaluated, so the Start gesture's unlock() can settle. */
export const SOUND_CHECK_DELAY_MS = 1000;

/** Every item whose condition holds, in SoundCheckId declaration order (problems, then cautions, then the hint). */
export function soundCheck(input: SoundCheckInput): readonly SoundCheckItem[] {
  const { audioStatus, volume, notificationsEnabled, notifyPermission, device } = input;
  const supported = audioStatus !== 'unsupported';
  const items: SoundCheckItem[] = [];
  if (!supported) {
    items.push({
      id: 'unsupported',
      kind: 'problem',
      text: "This browser can't play sound, so the alarm will be silent. The tab title will still flash.",
    });
  }
  if (audioStatus === 'locked') {
    items.push({
      id: 'locked',
      kind: 'problem',
      text: 'Sound is off until you tap or press a key on this page.',
    });
  }
  if (supported && volume === 0) {
    items.push({
      id: 'volume-zero',
      kind: 'problem',
      text: 'The alarm volume is 0%, so the alarm will be silent.',
    });
  }
  if (supported && device.appleTouch && !device.audioSession) {
    items.push({
      id: 'ios-silent-switch',
      kind: 'problem',
      text: 'On this version of iOS the Ring/Silent switch can mute the alarm. Keep the ringer on, or update to iOS 16.4 or later.',
    });
  }
  if (device.mobile) {
    items.push({
      id: 'mobile-background',
      kind: 'caution',
      text: 'Keep this page open with the screen on. The alarm may not ring while the phone is locked or the browser is in the background.',
    });
  }
  if (notificationsEnabled && notifyPermission === 'denied') {
    items.push({
      id: 'notifications-blocked',
      kind: 'caution',
      text: "Notifications are blocked in your browser settings, so a hidden tab can't show one when time's up.",
    });
  }
  if (supported && device.appleTouch && device.audioSession) {
    items.push({
      id: 'apple-volume-hint',
      kind: 'hint',
      text: "Chronograph can't check your volume or Focus settings. Play a sound preview in Settings to hear how loud the alarm will be.",
    });
  }
  return items;
}
