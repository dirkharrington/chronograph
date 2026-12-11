import { formatDuration, toDisplayLabel } from '../domain/duration';
import type { TimerSpec } from '../domain/timerMachine';
import type { VisibilitySource } from '../platform/types';
import type { AudioService } from '../audio/audioService';
import type { Settings } from '../settings/settingsStore';
import type { Notifier } from './notifier';
import type { TitleFlasher } from './titleFlasher';

/** Glue called by the timer controller's onRingStart/onRingStop. */
export interface Alarm {
  ring(timer: TimerSpec): void;
  silence(): void;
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
  return {
    ring(timer) {
      const settings = getSettings();
      const label = toDisplayLabel(timer.label);
      isolated(() => {
        // startLoop never rejects by contract; the catch covers a faulty implementation.
        audio.startLoop(settings.soundId, settings.volume).catch(() => undefined);
      });
      isolated(() => titleFlasher.start(label));
      isolated(() => {
        if (!visibility.isVisible() && settings.notificationsEnabled) {
          notifier.show("Time's up", label ?? formatDuration(timer.durationSeconds));
        }
      });
    },
    silence() {
      isolated(() => audio.stop());
      isolated(() => titleFlasher.stop());
      isolated(() => notifier.close());
    },
  };
}
