import { formatDuration } from '../../domain/duration';
import { useTimerActions } from '../../timer/useTimer';
import styles from './Recents.module.css';

const PRESET_MINUTES: readonly number[] = [1, 3, 5, 10, 25];

/**
 * Always shown, above the recents. Starting a preset hands focus to `onStarted` (the timer region) in every state, so the
 * result is the same whether or not the start adds the first recent. Presets have no Alt shortcuts and are not recents.
 */
export function PresetChips({ onStarted }: { onStarted: () => void }) {
  const actions = useTimerActions();
  return (
    <ul className={styles.chips} aria-label="Presets">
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
