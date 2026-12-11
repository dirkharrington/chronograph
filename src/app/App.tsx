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
import { useTheme } from '../theme/useTheme';
import styles from './App.module.css';
import { useServices } from './services';

/**
 * Autoplay policy: the first pointerdown or keydown anywhere unlocks audio (design 3.6), then both listeners go.
 * Capture phase, so a handler that stops propagation can't hide the gesture.
 */
function useAudioUnlock(): void {
  const { audio } = useServices();
  useEffect(() => {
    const events = ['pointerdown', 'keydown'] as const;
    const remove = (): void => {
      for (const name of events) document.removeEventListener(name, onGesture, true);
    };
    function onGesture(): void {
      remove();
      audio.unlock().catch(() => undefined); // the service reports its own status; a failed unlock stays locked
    }
    for (const name of events) document.addEventListener(name, onGesture, true);
    return remove;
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
  useTheme(useSettings().settings.theme); // keeps data-theme in step with the setting and the system
  useGlobalShortcuts();
  useAudioUnlock();

  return (
    <>
      <Background />
      <div className={styles['shell']}>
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
