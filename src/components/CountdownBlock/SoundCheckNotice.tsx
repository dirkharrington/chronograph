/* eslint-disable @typescript-eslint/unbound-method -- store and service methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useServices } from '../../app/services';
import { SOUND_CHECK_DELAY_MS, soundCheck, type SoundCheckId } from '../../audio/soundCheck';
import { useSettings } from '../../settings/useSettings';
import { focusTimer } from '../../timer/focusTimer';
import { useTimers } from '../../timer/useTimer';
import styles from './CountdownBlock.module.css';

/**
 * Plain statements about what could keep the alarm silent, next to the timer (design 3.13.3). It appears 1 s after a
 * timer starts, re-evaluates live, and stays dismissed per id until the page reloads (nothing is stored).
 */
export function SoundCheckNotice() {
  const { audio, device, notifier, scheduler, announce } = useServices();
  const { settings } = useSettings();
  const { timers } = useTimers();
  const audioStatus = useSyncExternalStore(audio.subscribe, audio.getStatus);
  // One notice for the page, shown while any timer runs or is paused (design 3.17.7).
  const active = timers.some(
    ({ state }) => state.status === 'running' || state.status === 'paused',
  );
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState<ReadonlySet<SoundCheckId>>(new Set());
  const announced = useRef<readonly SoundCheckId[]>([]);

  // Ready 1 s after the timer becomes active (a start, a restore, +1 min after a ring); off when idle or ringing.
  useEffect(() => {
    if (!active) return undefined;
    const handle = scheduler.setTimeout(() => {
      setReady(true);
    }, SOUND_CHECK_DELAY_MS);
    return () => {
      scheduler.clearTimeout(handle);
      setReady(false);
    };
  }, [active, scheduler]);

  const shown =
    ready && active
      ? soundCheck({
          audioStatus,
          volume: settings.volume,
          notificationsEnabled: settings.notificationsEnabled,
          notifyPermission: notifier.permission(),
          device,
        }).filter((item) => !dismissed.has(item.id))
      : [];
  const key = shown.map((item) => item.id).join(',');

  // Announce when the notice appears, and any line that appears while it is shown. Removals are silent.
  useEffect(() => {
    const before = announced.current;
    const added = shown.filter((item) => !before.includes(item.id));
    announced.current = shown.map((item) => item.id);
    if (added.length === 0) return;
    announce(`Sound check: ${added.map((item) => item.text).join(' ')}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for the ids of `shown`
  }, [key, announce]);

  if (shown.length === 0) return null;
  return (
    <div
      role="group"
      aria-labelledby="sound-check-title"
      className={styles.soundCheck}
      data-testid="sound-check-notice"
    >
      <p id="sound-check-title" className={styles.soundCheckTitle}>
        Sound check
      </p>
      <ul className={styles.soundCheckList}>
        {shown.map((item) => (
          <li
            key={item.id}
            className={`${styles.soundCheckItem} ${item.kind === 'problem' ? styles.soundCheckProblem : ''}`}
            data-check={item.id}
          >
            {item.text}
          </li>
        ))}
      </ul>
      <button
        type="button"
        className={styles.button}
        aria-label="Dismiss sound check"
        onClick={() => {
          setDismissed((prev) => new Set([...prev, ...shown.map((item) => item.id)]));
          // The Dismiss button unmounts with the notice, so hand focus to the timer section (design 3.13.3).
          focusTimer();
        }}
      >
        Dismiss
      </button>
    </div>
  );
}
