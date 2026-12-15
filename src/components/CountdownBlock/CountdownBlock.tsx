import { useRef } from 'react';
import { formatClock, toDisplayLabel } from '../../domain/duration';
import { ADJUST_STEP_MS, canAdjust, canClearLabel } from '../../domain/timerMachine';
import { useFocusView } from '../../focus/useFocusView';
import { useSettings } from '../../settings/useSettings';
import { useTimer, useTimerActions } from '../../timer/useTimer';
import styles from './CountdownBlock.module.css';
import { MissedNote } from './MissedNote';
import { ProgressBar } from './ProgressBar';
import { SoundCheckNotice } from './SoundCheckNotice';
import { useDocumentTitle } from './useDocumentTitle';

const ADJUST_BUTTONS = [
  { name: '\u22121 min', delta: -ADJUST_STEP_MS },
  { name: '+1 min', delta: ADJUST_STEP_MS },
] as const;

export function CountdownBlock() {
  const view = useTimer();
  const actions = useTimerActions();
  const { settings } = useSettings();
  const focus = useFocusView().on;
  useDocumentTitle(view);
  const sectionRef = useRef<HTMLElement>(null);

  const { state } = view;
  const idle = state.status === 'idle';
  const paused = state.status === 'paused';
  const active = state.status === 'running' || paused;
  const label = idle ? 'Ready' : (toDisplayLabel(state.timer.label) ?? 'Timer');

  return (
    <section
      ref={sectionRef}
      className={`${styles.block} ${focus ? styles.focus : ''}`}
      aria-labelledby="timer-label"
      tabIndex={-1}
      data-status={state.status}
    >
      <div className={styles.labelRow}>
        <h1 id="timer-label" className={styles.label}>
          {label}
        </h1>
        {!focus && canClearLabel(state) ? (
          <button
            type="button"
            className={`${styles.button} ${styles.iconButton}`}
            title="Clear label"
            onClick={() => {
              actions.clearLabel();
              sectionRef.current?.focus();
            }}
          >
            <svg
              className={styles.icon}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M6 6L18 18M18 6L6 18" />
            </svg>
            <span className={styles.srOnly}>Clear label {label}</span>
          </button>
        ) : null}
      </div>
      {paused ? (
        <span className={styles.badge} data-testid="paused-badge">
          Paused
        </span>
      ) : null}
      <div
        className={`${styles.digits} ${focus ? styles.digitsFocus : ''} ${idle ? styles.dim : ''} ${paused ? styles.reduced : ''}`}
        role="timer"
        aria-live="off"
        aria-labelledby="timer-label"
        data-testid="countdown-digits"
      >
        {formatClock(view.remainingMs)}
      </div>
      <ProgressBar
        value={view.progress}
        status={view.state.status}
        direction={settings.progressDirection}
      />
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
      {active && !focus ? (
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
      <SoundCheckNotice sectionRef={sectionRef} />
      {!focus && idle && view.missed !== null ? (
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
