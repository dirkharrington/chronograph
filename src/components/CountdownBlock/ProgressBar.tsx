import type { TimerState } from '../../domain/timerMachine';
import type { ProgressDirection } from '../../settings/settingsStore';
import styles from './CountdownBlock.module.css';

/**
 * Progress of the current timer. `value` is the elapsed fraction 0..1 (out-of-range or non-finite values are clamped).
 * 'fill' shows E = the rounded elapsed percent, named "Elapsed". 'drain' shows 100 - E, named "Remaining", so the two
 * always add up to 100. With no timer (idle) the bar is empty in both directions. The drawn width and the
 * announced value are the same number.
 */
export function ProgressBar(props: {
  value: number;
  status: TimerState['status'];
  direction: ProgressDirection;
  /** With several timers, the timer's unique name: "Elapsed, tea" (design 3.17.4). */
  name?: string;
}) {
  const fraction = Number.isFinite(props.value) ? Math.min(1, Math.max(0, props.value)) : 0;
  const elapsed = Math.round(fraction * 100);
  const drain = props.direction === 'drain';
  const percent = props.status === 'idle' ? 0 : drain ? 100 - elapsed : elapsed;
  return (
    <div
      className={styles.track}
      role="progressbar"
      aria-label={`${drain ? 'Remaining' : 'Elapsed'}${props.name === undefined ? '' : `, ${props.name}`}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <div className={styles.fill} style={{ width: `${percent}%` }} />
    </div>
  );
}
