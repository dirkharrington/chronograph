import { presetChipText } from '../../domain/presets';
import { usePointerStartGuard } from '../../recents/pointerStartGuard';
import { usePresets } from '../../presets/usePresets';
import { flushSync } from 'react-dom';
import type { StartResult } from '../../timer/timerController';
import { useTimerActions } from '../../timer/useTimer';
import styles from './Recents.module.css';

/**
 * Always above the recents when there are any presets (the user's, or the built-in five until they edit them).
 * Starting a preset hands focus to `onStarted` (the timer region) in every state, so the result is the same whether or
 * not the start adds the first recent. Presets have no Alt shortcuts and are not recents.
 */
export function PresetChips({ onStarted }: { onStarted: (result: StartResult) => void }) {
  const actions = useTimerActions();
  const { items } = usePresets();
  const allowStart = usePointerStartGuard();
  if (items.length === 0) return null;
  return (
    <ul className={styles.chips} aria-label="Presets">
      {items.map((preset) => {
        const text = presetChipText(preset);
        return (
          <li key={preset.id} className={styles.chipItem}>
            <button
              type="button"
              className={styles.chip}
              title={text}
              onClick={() => {
                // The second click of a double click lands here after the layout moved: ignore it (pointerStartGuard).
                if (!allowStart()) return;
                // flushSync, so the new timer's section is on the page when `onStarted` moves focus to it.
                const result = flushSync(() =>
                  actions.start({ label: preset.label, durationSeconds: preset.durationSeconds }),
                );
                onStarted(result);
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
