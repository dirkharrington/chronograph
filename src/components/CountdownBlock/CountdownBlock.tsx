import { memo, useRef } from 'react';
import { formatClock, toDisplayLabel } from '../../domain/duration';
import { ADJUST_STEP_MS, canAdjust, canClearLabel } from '../../domain/timerMachine';
import { leadTimer } from '../../domain/timerSet';
import { useFocusView } from '../../focus/useFocusView';
import { useSettings } from '../../settings/useSettings';
import type { TimerView } from '../../timer/timerController';
import { useTimerActions, useTimers } from '../../timer/useTimer';
import styles from './CountdownBlock.module.css';
import { MissedNote } from './MissedNote';
import { ProgressBar } from './ProgressBar';
import { SoundCheckNotice } from './SoundCheckNotice';
import { useDocumentTitle } from './useDocumentTitle';

const ADJUST_BUTTONS = [
  { name: '\u22121 min', delta: -ADJUST_STEP_MS },
  { name: '+1 min', delta: ADJUST_STEP_MS },
] as const;

/** Heading ids by position, so they are unique and the first keeps today's id (design 3.17.4). */
function headingId(index: number): string {
  return index === 0 ? 'timer-label' : `timer-label-${index + 1}`;
}

/**
 * The block with no timer: "Ready" and dimmed 0:00 (design 2.1).
 */
function IdleBlock({ focus }: { readonly focus: boolean }) {
  const { settings } = useSettings();
  return (
    <section
      className={`${styles.block} ${focus ? styles.focus : ''}`}
      aria-labelledby="timer-label"
      tabIndex={-1}
      data-status="idle"
    >
      <div className={styles.labelRow}>
        <h1 id="timer-label" className={styles.label}>
          Ready
        </h1>
      </div>
      <div
        className={`${styles.digits} ${focus ? styles.digitsFocus : ''} ${styles.dim}`}
        role="timer"
        aria-live="off"
        aria-labelledby="timer-label"
        data-testid="countdown-digits"
      >
        {formatClock(0)}
      </div>
      <ProgressBar value={0} status="idle" direction={settings.progressDirection} />
    </section>
  );
}

/** One timer's block, today's markup. Memoised on its view, so a tick re-renders only the block whose second changed. */
const TimerBlock = memo(function TimerBlock(props: {
  readonly view: TimerView;
  readonly index: number;
  readonly focus: boolean;
}) {
  const { view, index, focus } = props;
  const actions = useTimerActions();
  const { settings } = useSettings();
  // Focus target after Clear label, whose button unmounts.
  const sectionRef = useRef<HTMLElement>(null);

  const { state } = view;
  const paused = state.status === 'paused';
  const active = state.status === 'running' || paused;
  const label = toDisplayLabel(state.timer.label) ?? 'Timer';
  const labelId = headingId(index);

  return (
    <section
      ref={sectionRef}
      className={`${styles.block} ${focus ? styles.focus : ''}`}
      aria-labelledby={labelId}
      tabIndex={-1}
      data-status={state.status}
      data-timer-id={view.id}
    >
      <div className={styles.labelRow}>
        <h1 id={labelId} className={styles.label}>
          {label}
        </h1>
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
            <span className={styles.srOnly}>Clear label {label}</span>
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
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              actions.reset(view.id);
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
                // aria-disabled, not disabled: a focused button that turns off at 1:00 keeps focus (design 2.1).
                aria-disabled={enabled ? undefined : true}
                onClick={() => {
                  if (enabled) actions.adjust(view.id, delta);
                }}
              >
                {name}
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
});

/**
 * Until B16e (tiles and grid) the page shows one of today's blocks per timer, stacked, so a capacity-1 build that adopts
 * several stored timers still shows and stops each (design 3.17.3 item 10). The sound check notice and the missed notes
 * follow the blocks.
 */
export function CountdownBlock() {
  const { timers, missed } = useTimers();
  const actions = useTimerActions();
  // Focus view hides the extras (Clear label, -1/+1 min, missed note) but keeps the timer and its core controls.
  const focus = useFocusView().on;
  useDocumentTitle(leadTimer(timers));
  return (
    <div className={styles.stack}>
      {timers.length === 0 ? (
        <IdleBlock focus={focus} />
      ) : (
        timers.map((view, index) => (
          <TimerBlock key={view.id} view={view} index={index} focus={focus} />
        ))
      )}
      <SoundCheckNotice />
      {focus
        ? null
        : missed.map((entry) => (
            <MissedNote
              key={entry.id}
              missed={entry}
              onDismiss={() => {
                actions.dismissMissed(entry.id);
              }}
            />
          ))}
    </div>
  );
}
