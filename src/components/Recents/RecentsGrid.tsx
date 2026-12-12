import { formatDuration, toDisplayLabel } from '../../domain/duration';
import { useRecents } from '../../recents/useRecents';
import styles from './Recents.module.css';

/** Alt+1..Alt+9, then Alt+0 for the tenth card (design 2.3). */
function shortcutFor(index: number): string {
  return `Alt+${(index + 1) % 10}`;
}

/** The `ol` of cards. After a delete, focus goes to the next card, else the previous one, else `focusHeading`. */
export function RecentsGrid({ focusHeading }: { focusHeading: () => void }) {
  const recents = useRecents();
  const { items } = recents;

  function onDelete(index: number, id: string) {
    const neighbour = items[index + 1] ?? items[index - 1];
    if (neighbour === undefined) focusHeading();
    else document.getElementById(`recent-restart-${neighbour.id}`)?.focus();
    recents.remove(id);
  }

  return (
    <ol className={styles.grid}>
      {items.map((item, index) => {
        const label = toDisplayLabel(item.label);
        const length = formatDuration(item.durationSeconds);
        const name = label === null ? length : `${label}, ${length}`;
        return (
          <li key={item.id} className={styles.card} data-testid="recent-card">
            <button
              type="button"
              id={`recent-restart-${item.id}`}
              className={styles.restart}
              aria-keyshortcuts={shortcutFor(index)}
              onClick={() => recents.restart(index)}
            >
              <span className={styles.srOnly}>Restart</span>
              {' '}
              {label !== null && <span className={styles.cardLabel}>{label}</span>}
              {' '}
              <span className={styles.cardTime}>{length}</span>
            </button>
            <button
              type="button"
              className={styles.delete}
              aria-label={`Delete ${name}`}
              onClick={() => onDelete(index, item.id)}
            >
              <span aria-hidden="true">×</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
