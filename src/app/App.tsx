import { useEffect, useRef, useState } from 'react';
import { Background } from '../components/Background/Background';
import { CommandBar } from '../components/CommandBar/CommandBar';
import { CountdownBlock } from '../components/CountdownBlock/CountdownBlock';
import { RecentsArea } from '../components/Recents/RecentsArea';
import { SettingsDialog } from '../components/SettingsDialog/SettingsDialog';
import { TimesUpAlert } from '../components/TimesUpAlert/TimesUpAlert';
import { Toasts, type PwaStatus } from '../components/Toasts/Toasts';
import { TopBar } from '../components/TopBar/TopBar';
import { useGlobalShortcuts } from '../input/useGlobalShortcuts';
import { useSettings } from '../settings/useSettings';
import { findBackground } from '../assets/assets';
import { useTheme } from '../theme/useTheme';
import styles from './App.module.css';
import { useServices } from './services';

const GESTURES = ['pointerup', 'click', 'keydown'] as const;

/**
 * Autoplay policy (design 3.6): while audio is `locked`, every pointerup, click or keydown (capture, on `document`)
 * calls `unlock()`, because a touch grants user activation at pointerup and a key like Esc may be the first gesture.
 * Nothing is attached when audio is already ready or unsupported. The listeners and the subscription go only when
 * the status leaves `locked`, or on unmount; a gesture never removes them, so a rejected unlock is retried.
 */
function useAudioUnlock(): void {
  const { audio } = useServices();
  useEffect(() => {
    if (audio.getStatus() !== 'locked') return;
    const onGesture = (): void => {
      audio.unlock().catch(() => undefined); // a failed unlock leaves audio locked; the next gesture tries again
    };
    const detach = (): void => {
      for (const name of GESTURES) document.removeEventListener(name, onGesture, true);
      unsubscribe();
    };
    for (const name of GESTURES) document.addEventListener(name, onGesture, true);
    const unsubscribe = audio.subscribe(() => {
      if (audio.getStatus() !== 'locked') detach();
    });
    return detach;
  }, [audio]);
}

/**
 * iOS leaves the audio context suspended or interrupted after a call, Siri or a lock, and a ringing loop is silent
 * until it resumes. Once audio is ready, becoming visible again, a pageshow or the next gesture asks unlock() to
 * resume it (a no-op while the context is running). While locked, `useAudioUnlock` owns the gestures.
 */
function useAudioRecovery(): void {
  const { audio } = useServices();
  useEffect(() => {
    const recover = (): void => {
      if (audio.getStatus() !== 'ready') return;
      audio.unlock().catch(() => undefined);
    };
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') recover();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', recover);
    document.addEventListener('pointerup', recover);
    document.addEventListener('keydown', recover);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', recover);
      document.removeEventListener('pointerup', recover);
      document.removeEventListener('keydown', recover);
    };
  }, [audio]);
}

/**
 * Page assembly (design 2). Must be rendered inside `AppServicesProvider`. TimesUpAlert is mounted for the page's whole
 * life, never behind the ringing state: unmounting it while the alarm sounds would leave no Stop control.
 * `usePwa` is a hook passed in so the PWA registration stays at the composition root (main.tsx); pass a stable function.
 */
export function App({ usePwa }: { readonly usePwa: () => PwaStatus }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const pwa = usePwa();
  const { settings } = useSettings();
  const { manifest } = useServices();
  // Rotation always shows a photo (the store drops it when the manifest has none).
  const onPhoto =
    settings.rotation !== null || findBackground(manifest, settings.backgroundId) !== undefined;
  useTheme(settings.theme); // keeps data-theme in step with the setting and the system
  useGlobalShortcuts();
  useAudioUnlock();
  useAudioRecovery();

  return (
    <>
      <Background />
      <div className={styles['shell']} data-bg={onPhoto ? 'photo' : 'plain'}>
        <TopBar
          settingsButtonRef={settingsButtonRef}
          onOpenSettings={() => {
            setSettingsOpen(true);
          }}
        />
        <main className={styles['main']}>
          <CountdownBlock />
          <CommandBar />
          <RecentsArea />
        </main>
      </div>
      <SettingsDialog
        open={settingsOpen}
        onClose={() => {
          setSettingsOpen(false);
        }}
        returnFocusRef={settingsButtonRef}
      />
      <TimesUpAlert />
      <Toasts pwa={pwa} />
    </>
  );
}
