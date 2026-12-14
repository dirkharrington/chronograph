import { formatDuration, toDisplayLabel } from '../../domain/duration';
import { usePresets } from '../../presets/usePresets';
import { useTimerActions } from '../../timer/useTimer';
import styles from './Recents.module.css';

/** "tea · 4 min" or "4 min": the visible text is the whole accessible name. */
function chipText(label: string | null, durationSeconds: number): string {
  const shown = toDisplayLabel(label);
  const time = formatDuration(durationSeconds);
  return shown === null ? time : `${shown} · ${time}`;
}

/**
 * Always above the recents when there are any presets (the user's, or the built-in five until they edit them).
 * Starting a preset hands focus to `onStarted` (the timer region) in every state, so the result is the same whether or
 * not the start adds the first recent. Presets have no Alt shortcuts and are not recents.
 */
export function PresetChips({ onStarted }: { onStarted: () => void }) {
  const actions = useTimerActions();
  const { items } = usePresets();
  if (items.length === 0) return null;
  return (
    <ul className={styles.chips} aria-label="Presets">
      {items.map((preset) => {
        const text = chipText(preset.label, preset.durationSeconds);
        return (
          <li key={preset.id} className={styles.chipItem}>
            <button
              type="button"
              className={styles.chip}
              title={text}
              onClick={() => {
                actions.start({ label: preset.label, durationSeconds: preset.durationSeconds });
                onStarted();
              }}
            >
              {text}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
