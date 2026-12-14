import { soundCheck, type SoundCheckId } from '../../audio/soundCheck';
import type { AudioStatus } from '../../audio/audioService';
import type { NotifyPermission } from '../../alerts/notifier';
import type { DeviceTraits } from '../../platform/device';
import styles from './SettingsDialog.module.css';

/** Not listed here: the dialog already says them in its own words (design 3.13.3). */
const HIDDEN_HERE: ReadonlySet<SoundCheckId> = new Set(['unsupported', 'notifications-blocked']);

/**
 * "Sound check" under the volume slider: what could keep the alarm silent, evaluated at render. No dismissal and not a
 * live region (the notice next to the timer is the one that announces).
 */
export function SoundCheck(props: {
  readonly audioStatus: AudioStatus;
  readonly volume: number;
  readonly notificationsEnabled: boolean;
  readonly notifyPermission: NotifyPermission;
  readonly device: DeviceTraits;
}) {
  const items = soundCheck(props).filter((item) => !HIDDEN_HERE.has(item.id));
  const supported = props.audioStatus !== 'unsupported';
  // With no sound at all, the dialog's own note stands alone unless there is a real caution to add.
  if (!supported && items.length === 0) return null;
  return (
    <div className={styles['soundCheck']} data-testid="settings-sound-check">
      <p id="settings-sound-check-title" className={styles['soundCheckTitle']}>
        Sound check
      </p>
      {items.length === 0 ? (
        <p className={styles['soundCheckText']}>Nothing found that would keep the alarm silent.</p>
      ) : (
        <ul aria-labelledby="settings-sound-check-title" className={styles['soundCheckList']}>
          {items.map((item) => (
            <li
              key={item.id}
              className={`${styles['soundCheckItem']} ${item.kind === 'problem' ? styles['soundCheckProblem'] : ''}`}
              data-check={item.id}
            >
              {item.text}
            </li>
          ))}
        </ul>
      )}
      {supported ? (
        <p className={styles['soundCheckText']}>
          The bell next to each sound plays it at this volume, the same way the alarm will.
        </p>
      ) : null}
    </div>
  );
}
