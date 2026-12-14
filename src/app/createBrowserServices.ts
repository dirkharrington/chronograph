import { createAlarm } from '../alerts/alarm';
import { createNotifier } from '../alerts/notifier';
import { createTitleFlasher } from '../alerts/titleFlasher';
import { manifest } from '../assets/assets';
import {
  createAudioService,
  type AudioContextLike,
  type AudioServiceDeps,
} from '../audio/audioService';
import { synthRecipes } from '../audio/synthRecipes';
import type { OfflineAudioContextLike } from '../audio/synth';
import type { Clock, Scheduler, StorageEventSource, VisibilitySource } from '../platform/types';
import { createPresetsStore } from '../presets/presetsStore';
import { createRecentsStore } from '../recents/recentsStore';
import { createSettingsStore } from '../settings/settingsStore';
import { createAppStorage } from '../storage/appStorage';
import { createTimerController, type TimerController } from '../timer/timerController';
import type { AppServices } from './services';

type AudioContextCtor = new () => AudioContextLike;
type WindowWithAudio = Window & {
  AudioContext?: AudioContextCtor;
  webkitAudioContext?: AudioContextCtor;
  OfflineAudioContext?: OfflineCtor;
  webkitOfflineAudioContext?: OfflineCtor;
  navigator: Window['navigator'] & { audioSession?: { type: string } };
};
type OfflineCtor = new (
  channels: number,
  length: number,
  sampleRate: number,
) => OfflineAudioContextLike;

/** Window 'storage' events for localStorage only (design 3.11): sessionStorage events and blocked storage deliver nothing. */
export function createStorageEvents(win: Window): StorageEventSource {
  return {
    onStorage(listener) {
      const handler = (event: StorageEvent): void => {
        let local: Storage;
        try {
          local = win.localStorage;
        } catch {
          return;
        }
        if (event.storageArea !== local) return;
        listener(event.key, event.newValue);
      };
      win.addEventListener('storage', handler);
      return () => win.removeEventListener('storage', handler);
    },
  };
}

function createVisibility(win: Window): VisibilitySource {
  return {
    isVisible: () => win.document.visibilityState === 'visible',
    onWake(listener) {
      const onVisibility = (): void => {
        if (win.document.visibilityState === 'visible') listener();
      };
      win.document.addEventListener('visibilitychange', onVisibility);
      win.addEventListener('pageshow', listener);
      win.addEventListener('focus', listener);
      return () => {
        win.document.removeEventListener('visibilitychange', onVisibility);
        win.removeEventListener('pageshow', listener);
        win.removeEventListener('focus', listener);
      };
    },
  };
}

/** The browser ports of the audio service: Web Audio contexts and same-origin sound fetches. */
export function createAudioPorts(
  win: Window,
): Pick<
  AudioServiceDeps,
  'createContext' | 'createOfflineContext' | 'prepareSession' | 'fetchSound'
> {
  const audioWin = win as WindowWithAudio;
  return {
    prepareSession() {
      // WebKit's default session is "ambient", which the Ring/Silent switch mutes; "playback" ignores it.
      const session = audioWin.navigator.audioSession;
      if (session !== undefined && session.type !== 'playback') session.type = 'playback';
    },
    createContext() {
      const Ctor = audioWin.AudioContext ?? audioWin.webkitAudioContext;
      return Ctor === undefined ? null : new Ctor();
    },
    createOfflineContext(length, sampleRate) {
      const Ctor = audioWin.OfflineAudioContext ?? audioWin.webkitOfflineAudioContext;
      if (Ctor === undefined) throw new Error('OfflineAudioContext is unavailable');
      return new Ctor(1, length, sampleRate);
    },
    async fetchSound(url) {
      const response = await win.fetch(url);
      if (!response.ok) throw new Error(`Sound request failed: ${response.status}`);
      return response.arrayBuffer();
    },
  };
}

/** The only place that reads real browser globals (composition root). */
export function createBrowserServices(win: Window): AppServices {
  const clock: Clock = { now: () => Date.now() };
  const scheduler: Scheduler = {
    setTimeout: (callback, ms) => win.setTimeout(callback, ms),
    clearTimeout: (handle) => win.clearTimeout(handle),
  };
  const visibility = createVisibility(win);
  const storage = createAppStorage({
    // May throw SecurityError when storage is blocked; the adapter catches it and runs in memory.
    getBackend: () => win.localStorage,
    events: createStorageEvents(win),
  });
  const settings = createSettingsStore({ storage, manifest });
  const recents = createRecentsStore({ storage, clock, newId: () => win.crypto.randomUUID() });
  const presets = createPresetsStore({ storage, newId: () => win.crypto.randomUUID() });
  const audio = createAudioService({ ...createAudioPorts(win), manifest, recipes: synthRecipes });
  const notifier = createNotifier({
    NotificationCtor: (win as Window & { Notification?: typeof Notification }).Notification,
    getRegistration: async () => win.navigator.serviceWorker?.getRegistration(),
    focusWindow: () => win.focus(),
  });
  const titleFlasher = createTitleFlasher({ doc: win.document, scheduler });
  const alarm = createAlarm({
    audio,
    notifier,
    titleFlasher,
    visibility,
    getSettings: () => settings.getSnapshot(),
  });
  const controller = createTimerController({
    clock,
    scheduler,
    visibility,
    storage,
    onRingStart: (timer) => alarm.ring(timer),
    onRingStop: () => alarm.silence(),
  });
  // Disposing the controller (unmount, HMR) must not leave the alarm sounding with nothing left to stop it.
  const timer: TimerController = {
    ...controller,
    dispose() {
      controller.dispose();
      alarm.silence();
    },
  };
  return {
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
    // The live region belongs to AppServicesProvider, which supplies its own `announce` to the tree.
    announce: () => undefined,
  };
}
