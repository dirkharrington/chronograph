import { createAlarm } from '../alerts/alarm';
import { createNotifier } from '../alerts/notifier';
import { createTabIndicatorPort, startTabIndicator } from '../alerts/tabIndicator';
import { createTitleFlasher } from '../alerts/titleFlasher';
import { manifest } from '../assets/assets';
import {
  createAudioService,
  type AudioContextLike,
  type AudioServiceDeps,
  type AudioSessionPolicy,
} from '../audio/audioService';
import { synthRecipes } from '../audio/synthRecipes';
import type { OfflineAudioContextLike } from '../audio/synth';
import { createFocusViewStore } from '../focus/focusViewStore';
import { startKeepAwake } from '../focus/keepAwake';
import { createFullscreenPort } from '../platform/fullscreen';
import { createWakeLockPort } from '../platform/wakeLock';
import { detectDevice } from '../platform/device';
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
    // Wake signals: the tab turning visible, a page restored from the back/forward cache (pageshow) and window focus
    // (design Q47). Only visibilitychange is filtered on visibility; pageshow and focus call the listener as they come.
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

function setSessionType(win: WindowWithAudio, type: 'playback' | 'auto'): void {
  try {
    const session = win.navigator.audioSession;
    if (session !== undefined && session.type !== type) session.type = type;
  } catch {
    // WebKit throws InvalidStateError for a detached document; the alarm still plays on the default session.
  }
}

/**
 * The session policy the app ships (design 3.13, ADR 0010). 'on-sound' claims playback only while a preview or alarm
 * sounds. It passed the iPhone checklist S0-S8 (B25c) on 2026-12-14; 'while-armed' stays as the tested fallback.
 */
export const AUDIO_SESSION_POLICY: AudioSessionPolicy = 'on-sound';

/** The browser ports of the audio service: Web Audio contexts and same-origin sound fetches. */
export function createAudioPorts(win: Window): Pick<
  AudioServiceDeps,
  'createContext' | 'createOfflineContext' | 'fetchSound'
> & {
  readonly session: NonNullable<AudioServiceDeps['session']>;
} {
  const audioWin = win as WindowWithAudio;
  return {
    session: {
      // "playback" is exclusive (it pauses the user's other audio) but the Ring/Silent switch does not mute it;
      // "auto" gives a Web Audio-only page the mixable default. Both are no-ops without navigator.audioSession.
      claim: () => setSessionType(audioWin, 'playback'),
      release: () => setSessionType(audioWin, 'auto'),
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
export function createBrowserServices(
  win: Window,
  options: { readonly sessionPolicy?: AudioSessionPolicy } = {},
): AppServices {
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
  const recents = createRecentsStore({
    storage,
    clock,
    newId: () => win.crypto.randomUUID(),
    visibility,
  });
  const presets = createPresetsStore({ storage, newId: () => win.crypto.randomUUID() });
  const audio = createAudioService({
    ...createAudioPorts(win),
    sessionPolicy: options.sessionPolicy ?? AUDIO_SESSION_POLICY,
    manifest,
    recipes: synthRecipes,
  });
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
  // Built after the alarm and settings: the ring callbacks below call the alarm, which reads settings when it rings.
  const controller = createTimerController({
    clock,
    scheduler,
    visibility,
    storage,
    // Until the 2.0.0 controller (B16d) the 1.21.0 callbacks feed the alarm one timer at a time.
    onRingStart: (timer) => alarm.update([{ id: 'only', timer }]),
    onRingStop: () => alarm.update([]),
  });
  // Runs synchronously from the timer change, so a Start click's activation is still live (design 3.13.2).
  const syncArmed = (): void => audio.setArmed(controller.getSnapshot().state.status !== 'idle');
  syncArmed();
  // Runs for the page's life, like keep-awake (design 3.16).
  startTabIndicator({
    timer: controller,
    settings,
    clock,
    scheduler,
    visibility,
    port: createTabIndicatorPort({
      doc: win.document,
      nav: win.navigator,
      base: import.meta.env.BASE_URL,
    }),
  });
  const unsubscribeArmed = controller.subscribe(syncArmed);
  // Disposing the controller (unmount, HMR) must not leave the alarm sounding with nothing left to stop it.
  const timer: TimerController = {
    ...controller,
    dispose() {
      unsubscribeArmed();
      controller.dispose();
      alarm.update([]);
    },
  };
  const focusView = createFocusViewStore({ fullscreen: createFullscreenPort(win.document), clock });
  // Runs for the page's life: the browser releases the lock on unload (design 3.15.2).
  startKeepAwake({ focusView, wakeLock: createWakeLockPort(win.navigator), visibility });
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
    device: detectDevice(win.navigator),
    focusView,
    // The live region belongs to AppServicesProvider, which supplies its own `announce` to the tree.
    announce: () => undefined,
  };
}
