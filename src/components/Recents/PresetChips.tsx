import { formatDuration } from '../../domain/duration';
import { useTimerActions } from '../../timer/useTimer';
import styles from './Recents.module.css';

const PRESET_MINUTES: readonly number[] = [1, 3, 5, 10, 25];

/** Shown while there are no recents. Starting a preset hands focus to `onStarted` because the chips go away. */
export function PresetChips({ onStarted }: { onStarted: () => void }) {
  const actions = useTimerActions();
  return (
    <ul className={styles.chips}>
      {PRESET_MINUTES.map((minutes) => (
        <li key={minutes}>
          <button
            type="button"
            className={styles.chip}
            onClick={() => {
              actions.start({ label: null, durationSeconds: minutes * 60 });
              onStarted();
            }}
          >
            {formatDuration(minutes * 60)}
          </button>
        </li>
      ))}
    </ul>
  );
}
