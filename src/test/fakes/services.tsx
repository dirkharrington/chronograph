import type { ReactNode } from 'react';
import { createAlarm, type Alarm } from '../../alerts/alarm';
import type { Notifier } from '../../alerts/notifier';
import { manifest } from '../../assets/assets';
import type { AudioService, AudioStatus } from '../../audio/audioService';
import { createFocusViewStore } from '../../focus/focusViewStore';
import type { DeviceTraits } from '../../platform/device';
import { AppServicesProvider, type AppServices } from '../../app/services';
import { createPresetsStore } from '../../presets/presetsStore';
import { createRecentsStore } from '../../recents/recentsStore';
import { createSettingsStore } from '../../settings/settingsStore';
import { createAppStorage } from '../../storage/appStorage';
import type { TimerState } from '../../domain/timerMachine';
import { activeKey, timersKey } from '../../storage/keys';
import type { TimerSet } from '../../domain/timerSet';
import { createTimerController, type TimerView } from '../../timer/timerController';
import { createFakeFullscreen, type FakeFullscreen } from './fullscreen';
import { FakeClock } from './fakeClock';
import { createFakeIds, createFakeUuids } from './fakeIds';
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
  readonly fullscreen: FakeFullscreen;
  readonly audioCalls: string[];
  /** Sets the fake audio status and tells subscribers (starts 'ready'). */
  readonly setAudioStatus: (status: AudioStatus) => void;
  /** The first timer's view (fails the test when none is set), for tests that act on the one timer. */
  readonly first: () => TimerView;
  /** The first timer's state, or idle when none is set. */
  readonly state: () => TimerState;
  readonly Wrapper: (props: { children: ReactNode }) => React.JSX.Element;
}

/** Real stores and controller over fake clock, scheduler and storage; recording audio and notifier. */
export function createHarness(
  stored?: TimerState,
  options: {
    readonly device?: DeviceTraits;
    readonly fullscreen?: FakeFullscreen;
    /** Until B16j: 1 (the default here) keeps 1.21.0's replace-on-start; 4 is the several-timers behaviour. */
    readonly capacity?: 1 | 4;
    /** Written to chronograph.timers before the controller exists, like a reloaded page. */
    readonly timers?: TimerSet;
  } = {},
): Harness {
  const clock = new FakeClock(1_000_000);
  const scheduler = new ManualScheduler(clock);
  const visibility = new FakeVisibility();
  const backend = new FakeBackend();
  const events = new FakeStorageEvents();
  const storage = createAppStorage({ getBackend: () => backend, events });
  // Written before the controller is created, so the controller restores it at boot like a reloaded page.
  if (stored !== undefined) storage.write(activeKey, stored);
  if (options.timers !== undefined) storage.write(timersKey, options.timers);
  const settings = createSettingsStore({ storage, manifest });
  const recents = createRecentsStore({ storage, clock, newId: createFakeIds(), visibility });
  let presetSeq = 0;
  const presets = createPresetsStore({
    storage,
    // UUID-shaped, like the ids win.crypto.randomUUID gives in the browser build, but deterministic.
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
    newId: createFakeUuids(),
    onRingingChange: (ringing) => alarm.update(ringing),
    capacity: options.capacity ?? 1,
  });
  const fullscreen = options.fullscreen ?? createFakeFullscreen();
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
    focusView: createFocusViewStore({ fullscreen, clock }),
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
    fullscreen,
    audioCalls,
    state: () => timer.getSnapshot().timers[0]?.state ?? { status: 'idle' },
    first: () => {
      const found = timer.getSnapshot().timers[0];
      if (found === undefined) throw new Error('no timer is set');
      return found;
    },
    setAudioStatus,
    Wrapper,
  };
}
