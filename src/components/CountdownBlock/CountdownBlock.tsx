import { formatClock, toDisplayLabel } from '../../domain/duration';
import { ADJUST_STEP_MS, canAdjust } from '../../domain/timerMachine';
import { useTimer, useTimerActions } from '../../timer/useTimer';
import styles from './CountdownBlock.module.css';
import { MissedNote } from './MissedNote';
import { ProgressBar } from './ProgressBar';
import { useDocumentTitle } from './useDocumentTitle';

const ADJUST_BUTTONS = [
  { name: '\u22121 min', delta: -ADJUST_STEP_MS },
  { name: '+1 min', delta: ADJUST_STEP_MS },
] as const;

export function CountdownBlock() {
  const view = useTimer();
  const actions = useTimerActions();
  useDocumentTitle(view);

  const { state } = view;
  const idle = state.status === 'idle';
  const paused = state.status === 'paused';
  const active = state.status === 'running' || paused;
  const label = idle ? 'Ready' : (toDisplayLabel(state.timer.label) ?? 'Timer');

  return (
    <section
      className={styles.block}
      aria-labelledby="timer-label"
      tabIndex={-1}
      data-status={state.status}
    >
      <h1 id="timer-label" className={styles.label}>
        {label}
      </h1>
      {paused ? (
        <span className={styles.badge} data-testid="paused-badge">
          Paused
        </span>
      ) : null}
      <div
        className={`${styles.digits} ${idle ? styles.dim : ''} ${paused ? styles.reduced : ''}`}
        role="timer"
        aria-live="off"
        aria-labelledby="timer-label"
        data-testid="countdown-digits"
      >
        {formatClock(view.remainingMs)}
      </div>
      <ProgressBar value={view.progress} />
      {active ? (
        <div className={styles.controls}>
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              actions.togglePause();
            }}
          >
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              actions.reset();
            }}
          >
            Reset
          </button>
        </div>
      ) : null}
      {active ? (
        <div role="group" aria-label="Adjust time" className={styles.controls}>
          {ADJUST_BUTTONS.map(({ name, delta }) => {
            const enabled = canAdjust(state, view.remainingMs, delta);
            return (
              <button
                key={name}
                type="button"
                className={styles.button}
                aria-disabled={enabled ? undefined : true}
                onClick={() => {
                  if (enabled) actions.adjust(delta);
                }}
              >
                {name}
              </button>
            );
          })}
        </div>
      ) : null}
      {idle && view.missed !== null ? (
        <MissedNote
          missed={view.missed}
          onDismiss={() => {
            actions.dismissMissed();
          }}
        />
      ) : null}
    </section>
  );
}
