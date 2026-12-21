import { toDisplayLabel } from '../../domain/duration';
import type { MissedTimer } from '../../domain/timerMachine';
import styles from './CountdownBlock.module.css';

function formatEndTime(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
}

/** "‘tea’ finished at 14:05" for a timer that ended while the app was closed. */
/** With several notes each button also carries its timer's name for screen readers: "Dismiss tea". */
export function MissedNote(props: { missed: MissedTimer; onDismiss: () => void; name?: string }) {
  const label = toDisplayLabel(props.missed.timer.label);
  const time = formatEndTime(props.missed.endedAtMs);
  const text = label === null ? `Timer finished at ${time}` : `‘${label}’ finished at ${time}`;
  return (
    <p className={styles.missed} data-testid="missed-note">
      <span>{text}</span>
      <button type="button" className={styles.button} onClick={props.onDismiss}>
        Dismiss
        {props.name === undefined ? null : (
          <>
            {' '}
            <span className={styles.srOnly}>{props.name}</span>
          </>
        )}
      </button>
    </p>
  );
}
