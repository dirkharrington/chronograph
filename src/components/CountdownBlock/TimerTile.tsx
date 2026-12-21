import { memo, useRef } from 'react';
import { flushSync } from 'react-dom';
import { formatClock } from '../../domain/duration';
import { ADJUST_STEP_MS, canAdjust, canClearLabel } from '../../domain/timerMachine';
import { useSettings } from '../../settings/useSettings';
import { focusTimer } from '../../timer/focusTimer';
import type { TimerView } from '../../timer/timerController';
import { useTimerActions } from '../../timer/useTimer';
import styles from './CountdownBlock.module.css';
import { ProgressBar } from './ProgressBar';

const ADJUST_BUTTONS = [
  { name: '\u22121 min', delta: -ADJUST_STEP_MS },
  { name: '+1 min', delta: ADJUST_STEP_MS },
] as const;

/** Heading ids by position, so they are unique and the first keeps today's id (design 3.17.4). */
export function headingId(index: number): string {
  return index === 0 ? 'timer-label' : `timer-label-${index + 1}`;
}

/** Visible text first, then the timer's name for screen readers when several are set: "Pause tea". */
function Named(props: { readonly text: string; readonly name: string | null }) {
  return (
    <>
      {props.text}
      {props.name === null ? null : (
        <>
          {' '}
          <span className={styles.srOnly}>{props.name}</span>
        </>
      )}
    </>
  );
}

/**
 * One timer's tile (design 3.17.4). Memoised on its view, so a tick re-renders only the tile whose second changed.
 * `name` is the timer's unique display name; `several` is true with two or more timers, which turns the heading into
 * an h2 and adds the name to every repeated control.
 */
export const TimerTile = memo(function TimerTile(props: {
  readonly view: TimerView;
  readonly index: number;
  readonly name: string;
  readonly several: boolean;
  readonly focus: boolean;
}) {
  const { view, index, name, several, focus } = props;
  const actions = useTimerActions();
  const { settings } = useSettings();
  // Focus target after Clear label, whose button unmounts.
  const sectionRef = useRef<HTMLElement>(null);

  const { state } = view;
  const paused = state.status === 'paused';
  const active = state.status === 'running' || paused;
  const labelId = headingId(index);
  const suffix = several ? name : null;
  const Heading = several ? 'h2' : 'h1';

  return (
    <section
      ref={sectionRef}
      className={`${styles.block} ${several ? styles.tile : ''} ${focus ? styles.focus : ''}`}
      aria-labelledby={labelId}
      tabIndex={-1}
      data-status={state.status}
      data-timer-id={view.id}
    >
      <div className={styles.labelRow}>
        <Heading id={labelId} className={styles.label}>
          {name}
        </Heading>
        {!focus && canClearLabel(state) ? (
          <button
            type="button"
            className={`${styles.button} ${styles.iconButton}`}
            title="Clear label"
            onClick={() => {
              // The button unmounts on the next render, so focus moves to the section (design 2.1).
              actions.clearLabel(view.id);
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
            <span className={styles.srOnly}>Clear label {name}</span>
          </button>
        ) : null}
      </div>
      {paused ? (
        <span className={styles.badge} data-testid="paused-badge">
          Paused
        </span>
      ) : null}
      {/* aria-live stays off (design 2.1); spoken updates come from LiveAnnouncer, not from the ticking digits. */}
      <div
        className={`${styles.digits} ${focus ? styles.digitsFocus : ''} ${paused ? styles.reduced : ''}`}
        role="timer"
        aria-live="off"
        aria-labelledby={labelId}
        data-testid="countdown-digits"
      >
        {formatClock(view.remainingMs)}
      </div>
      <ProgressBar
        value={view.progress}
        status={state.status}
        direction={settings.progressDirection}
        {...(several ? { name } : {})}
      />
      {active ? (
        <div className={styles.controls}>
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              actions.togglePause(view.id);
            }}
          >
            <Named text={paused ? 'Resume' : 'Pause'} name={suffix} />
          </button>
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              actions.reset(view.id);
            }}
          >
            <Named text="Reset" name={suffix} />
          </button>
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              // flushSync, so the tile is gone from the page when focus goes to what is left (design 3.17.6).
              flushSync(() => {
                actions.stop(view.id);
              });
              focusTimer();
            }}
          >
            <Named text="Stop" name={suffix} />
          </button>
        </div>
      ) : null}
      {active && !focus ? (
        <div
          role="group"
          aria-label={several ? `Adjust time, ${name}` : 'Adjust time'}
          className={styles.controls}
        >
          {ADJUST_BUTTONS.map(({ name: text, delta }) => {
            const enabled = canAdjust(state, view.remainingMs, delta);
            return (
              <button
                key={text}
                type="button"
                className={styles.button}
                // aria-disabled, not disabled: a focused button that turns off at 1:00 keeps focus (design 2.1).
                aria-disabled={enabled ? undefined : true}
                onClick={() => {
                  if (enabled) actions.adjust(view.id, delta);
                }}
              >
                <Named text={text} name={suffix} />
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
});
