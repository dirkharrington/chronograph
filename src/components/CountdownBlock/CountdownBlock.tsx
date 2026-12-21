import { formatClock } from '../../domain/duration';
import { timerNames, type ActiveTimer } from '../../domain/timerSet';
import { useFocusView } from '../../focus/useFocusView';
import { useSettings } from '../../settings/useSettings';
import { useTimerActions, useTimers } from '../../timer/useTimer';
import styles from './CountdownBlock.module.css';
import { MissedNote } from './MissedNote';
import { ProgressBar } from './ProgressBar';
import { SoundCheckNotice } from './SoundCheckNotice';
import { TimerTile } from './TimerTile';
import { useDocumentTitle } from './useDocumentTitle';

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

/** The names of the missed timers, unique among themselves (a note says "Dismiss tea" for the one that finished). */
function missedNames(missed: readonly { id: string; timer: ActiveTimer['state']['timer'] }[]) {
  return timerNames(
    missed.map(({ id, timer }) => ({ id, state: { status: 'ringing', timer, endedAtMs: 0 } })),
  );
}

/**
 * The container (design 3.17.4): the idle block, or one tile per timer in an equal grid. With two or more a visually
 * hidden `h1#timers-heading` names the group and each tile heading is an `h2`. The sound check notice and the missed
 * notes follow the grid.
 */
export function CountdownBlock() {
  const { timers, missed } = useTimers();
  const actions = useTimerActions();
  // Focus view hides the extras (Clear label, -1/+1 min, missed note) but keeps the timers and their core controls.
  const focus = useFocusView().on;
  useDocumentTitle(timers);
  const several = timers.length > 1;
  const names = timerNames(timers);
  const notes = missedNames(missed);
  return (
    <div className={styles.stack}>
      {timers.length === 0 ? (
        <IdleBlock focus={focus} />
      ) : (
        <>
          {several ? (
            <h1 id="timers-heading" className={styles.srOnly} tabIndex={-1}>
              {timers.length} timers
            </h1>
          ) : null}
          <div className={styles.grid} data-count={timers.length}>
            {timers.map((view, index) => (
              <TimerTile
                key={view.id}
                view={view}
                index={index}
                name={names.get(view.id) as string}
                several={several}
                focus={focus}
              />
            ))}
          </div>
        </>
      )}
      <SoundCheckNotice />
      {focus
        ? null
        : missed.map((entry) => (
            <MissedNote
              key={entry.id}
              missed={entry}
              {...(missed.length > 1 ? { name: notes.get(entry.id) as string } : {})}
              onDismiss={() => {
                actions.dismissMissed(entry.id);
              }}
            />
          ))}
    </div>
  );
}
