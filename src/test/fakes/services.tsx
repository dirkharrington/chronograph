import type { ReactNode } from 'react';
import { createAlarm, type Alarm } from '../../alerts/alarm';
import type { Notifier } from '../../alerts/notifier';
import { manifest } from '../../assets/assets';
import type { AudioService, AudioStatus } from '../../audio/audioService';
import type { DeviceTraits } from '../../platform/device';
import { AppServicesProvider, type AppServices } from '../../app/services';
import { createPresetsStore } from '../../presets/presetsStore';
import { createRecentsStore } from '../../recents/recentsStore';
import { createSettingsStore } from '../../settings/settingsStore';
import { createAppStorage } from '../../storage/appStorage';
import type { TimerState } from '../../domain/timerMachine';
import { activeKey } from '../../storage/keys';
import { createTimerController } from '../../timer/timerController';
import { FakeClock } from './fakeClock';
import { createFakeIds } from './fakeIds';
import { FakeBackend, FakeStorageEvents } from './fakeStorage';
import { FakeVisibility } from './fakeVisibility';
import { ManualScheduler } from './manualScheduler';

export interface Harness {
  readonly services: AppServices;
  readonly clock: FakeClock;
  readonly scheduler: ManualScheduler;
  readonly visibility: FakeVisibility;
  readonly backend: FakeBackend;
  readonly events: FakeStorageEvents;
  readonly alarm: Alarm;
  readonly audioCalls: string[];
  /** Sets the fake audio status and tells subscribers (starts 'ready'). */
  readonly setAudioStatus: (status: AudioStatus) => void;
  readonly Wrapper: (props: { children: ReactNode }) => React.JSX.Element;
}

/** Real stores and controller over fake clock, scheduler and storage; recording audio and notifier. */
export function createHarness(
  stored?: TimerState,
  options: { readonly device?: DeviceTraits } = {},
): Harness {
  const clock = new FakeClock(1_000_000);
  const scheduler = new ManualScheduler(clock);
  const visibility = new FakeVisibility();
  const backend = new FakeBackend();
  const events = new FakeStorageEvents();
  const storage = createAppStorage({ getBackend: () => backend, events });
  if (stored !== undefined) storage.write(activeKey, stored);
  const settings = createSettingsStore({ storage, manifest });
  const recents = createRecentsStore({ storage, clock, newId: createFakeIds(), visibility });
  let presetSeq = 0;
  const presets = createPresetsStore({
    storage,
    newId: () => `20000000-0000-4000-8000-${String(++presetSeq).padStart(12, '0')}`,
  });
  const audioCalls: string[] = [];
  let audioStatus: AudioStatus = 'ready';
  const audioListeners = new Set<() => void>();
  const audio: AudioService = {
    getStatus: () => audioStatus,
    subscribe(listener) {
      audioListeners.add(listener);
      return () => audioListeners.delete(listener);
    },
    unlock: () => Promise.resolve(),
    preview: () => Promise.resolve(),
    startLoop(soundId) {
      audioCalls.push(`loop:${soundId}`);
      return Promise.resolve();
    },
    setVolume: () => undefined,
    setArmed: () => undefined,
    stop() {
      audioCalls.push('stop');
    },
  };
  const notifier: Notifier = {
    permission: () => 'granted',
    request: () => Promise.resolve('granted'),
    show: () => undefined,
    close: () => undefined,
  };
  const alarm = createAlarm({
    audio,
    notifier,
    titleFlasher: { start: () => undefined, stop: () => undefined, setBase: () => undefined },
    visibility,
    getSettings: () => settings.getSnapshot(),
  });
  const timer = createTimerController({
    clock,
    scheduler,
    visibility,
    storage,
    onRingStart: (t) => alarm.ring(t),
    onRingStop: () => alarm.silence(),
  });
  const services: AppServices = {
    clock,
    scheduler,
    visibility,
    storage,
    manifest,
    settings,
    recents,
    presets,
    timer,
    audio,
    notifier,
    device: options.device ?? {
      appleTouch: false,
      mobile: false,
      audioSession: false,
      altDigitsTaken: false,
    },
    announce: () => undefined,
  };
  const setAudioStatus = (status: AudioStatus): void => {
    audioStatus = status;
    audioListeners.forEach((l) => l());
  };
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <AppServicesProvider services={services}>{children}</AppServicesProvider>
  );
  return {
    services,
    clock,
    scheduler,
    visibility,
    backend,
    events,
    alarm,
    audioCalls,
    setAudioStatus,
    Wrapper,
  };
}
