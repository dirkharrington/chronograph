/* eslint-disable @typescript-eslint/unbound-method -- store and controller methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { AssetManifest } from '../assets/assets';
import type { AudioService } from '../audio/audioService';
import type { Notifier } from '../alerts/notifier';
import { createAnnouncer, useMinuteLeftAnnouncement } from '../components/LiveAnnouncer/announcer';
import { LiveAnnouncer } from '../components/LiveAnnouncer/LiveAnnouncer';
import type { FocusViewStore } from '../focus/focusViewStore';
import type { DeviceTraits } from '../platform/device';
import type { Clock, Scheduler, VisibilitySource } from '../platform/types';
import type { PresetsStore } from '../presets/presetsStore';
import type { RecentsStore } from '../recents/recentsStore';
import type { SettingsStore } from '../settings/settingsStore';
import type { AppStorage } from '../storage/appStorage';
import type { TimerController } from '../timer/timerController';

export interface AppServices {
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly visibility: VisibilitySource;
  readonly storage: AppStorage;
  readonly manifest: AssetManifest;
  readonly settings: SettingsStore;
  readonly recents: RecentsStore;
  readonly presets: PresetsStore; // 1.13.0 (B7)
  readonly timer: TimerController;
  readonly audio: AudioService;
  readonly notifier: Notifier;
  readonly device: DeviceTraits; // 1.14.0 (B24): detectDevice(window.navigator), read once; hints only
  readonly focusView: FocusViewStore; // 1.18.0 (B9)
  readonly announce: (message: string) => void; // writes to the polite live region
}

const ServicesContext = createContext<AppServices | null>(null);

/**
 * Provides the services and owns the live region: `announce` seen through `useServices()` writes to the
 * `LiveAnnouncer` rendered here, whatever `services.announce` was.
 */
export function AppServicesProvider(props: {
  services: AppServices;
  children: ReactNode;
}): React.JSX.Element {
  const { services, children } = props;
  // Passing the factory (not calling it) creates one announcer per provider mount, not one per render.
  const [announcer] = useState(createAnnouncer);
  const value = useMemo<AppServices>(
    () => ({ ...services, announce: announcer.announce }),
    [services, announcer],
  );
  useMinuteLeftAnnouncement(services.timer, announcer.announce);
  return (
    <ServicesContext value={value}>
      {children}
      <LiveAnnouncer announcer={announcer} />
    </ServicesContext>
  );
}

/** Throws outside the provider: that is a programming error. */
export function useServices(): AppServices {
  const services = useContext(ServicesContext);
  if (services === null) throw new Error('useServices must be used inside AppServicesProvider');
  return services;
}

export { createBrowserServices } from './createBrowserServices';
