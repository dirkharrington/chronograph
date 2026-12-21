import { formatDuration, toDisplayLabel } from '../domain/duration';
import type { TimerSpec } from '../domain/timerMachine';
import type { VisibilitySource } from '../platform/types';
import type { AudioService } from '../audio/audioService';
import type { Settings } from '../settings/settingsStore';
import type { Notifier } from './notifier';
import type { TitleFlasher } from './titleFlasher';

/** One ringing timer as `Alarm.update` receives it (contract 2.0.0). */
export interface RingingTimer {
  readonly id: string;
  readonly timer: TimerSpec;
}

/** Glue called by the timer controller when the ringing list changes: one alarm for every ringing timer. */
export interface Alarm {
  update(ringing: readonly RingingTimer[]): void;
}

/** Runs one alarm channel; a failure in it never reaches the others or the timer (design 3.7, T14). */
function isolated(channel: () => void): void {
  try {
    channel();
  } catch {
    // ignored on purpose: each channel fails on its own
  }
}

export function createAlarm(deps: {
  audio: AudioService;
  notifier: Notifier;
  titleFlasher: TitleFlasher;
  visibility: VisibilitySource;
  getSettings: () => Settings;
}): Alarm {
  const { audio, notifier, titleFlasher, visibility, getSettings } = deps;
  let previous: readonly RingingTimer[] = [];

  const nameOf = (item: RingingTimer): string =>
    toDisplayLabel(item.timer.label) ?? formatDuration(item.timer.durationSeconds);

  return {
    update(ringing) {
      const before = previous;
      previous = ringing;
      if (ringing.length === 0) {
        if (before.length === 0) return;
        isolated(() => audio.stop());
        isolated(() => titleFlasher.stop());
        isolated(() => notifier.close());
        return;
      }
      const settings = getSettings();
      const titleLabel =
        ringing.length === 1
          ? toDisplayLabel((ringing[0] as RingingTimer).timer.label)
          : `${String(ringing.length)} timers`;
      if (before.length === 0) {
        isolated(() => {
          // startLoop never rejects by contract; the catch covers a faulty implementation.
          audio.startLoop(settings.soundId, settings.volume).catch(() => undefined);
        });
      }
      isolated(() => titleFlasher.start(titleLabel));
      const beforeIds = new Set(before.map((item) => item.id));
      const nowIds = new Set(ringing.map((item) => item.id));
      const joined = ringing.some((item) => !beforeIds.has(item.id));
      const left = before.some((item) => !nowIds.has(item.id));
      if (!joined && !left) return;
      isolated(() => {
        if (!visibility.isVisible() && settings.notificationsEnabled) {
          notifier.show("Time's up", ringing.map(nameOf).join(', '));
        } else if (!joined) {
          notifier.close();
        }
      });
    },
  };
}
