import styles from './CountdownBlock.module.css';

/** Elapsed share of the current timer, 0..1. Out-of-range or non-finite values are clamped. */
export function ProgressBar(props: { value: number }) {
  const fraction = Number.isFinite(props.value) ? Math.min(1, Math.max(0, props.value)) : 0;
  const percent = Math.round(fraction * 100);
  return (
    <div
      className={styles.track}
      role="progressbar"
      aria-label="Elapsed"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <div className={styles.fill} style={{ width: `${percent}%` }} />
    </div>
  );
}
