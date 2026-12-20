/* eslint-disable @typescript-eslint/unbound-method -- service methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useServices } from '../../app/services';
import { toDisplayLabel } from '../../domain/duration';
import { useTimer, useTimerActions } from '../../timer/useTimer';
import styles from './TimesUpAlert.module.css';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Local 24-hour HH:MM. */
export function formatClockTime(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Modal alert shown while the timer is ringing. Esc (the dialog's cancel event) means Stop, never a bare close.
 * "Ended at" appears exactly when the controller reports a late ring (view.lateRing, contract 1.7.0): a ring that
 * started more than 60 s after its end (reload, device sleep, adopted from another tab). Never inferred here.
 */
export function TimesUpAlert() {
  const { state, lateRing } = useTimer();
  const { stop, addMinute } = useTimerActions();
  const { audio, timer } = useServices();
  const audioStatus = useSyncExternalStore(audio.subscribe, audio.getStatus);

  const ringing = state.status === 'ringing';

  const dialogRef = useRef<HTMLDialogElement>(null);
  const stopRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<Element | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current as HTMLDialogElement; // always mounted
    if (ringing) {
      // Remember where focus was so it can go back there when the alert closes.
      returnFocusRef.current = document.activeElement;
      dialog.showModal();
      stopRef.current?.focus();
      return;
    }
    dialog.close(); // a no-op when already closed (first render)
    // Put focus back where it was before the ring, unless that element has since left the page.
    const back = returnFocusRef.current;
    returnFocusRef.current = null;
    if (back instanceof HTMLElement && back.isConnected) back.focus();
  }, [ringing]);

  const label = state.status === 'ringing' ? toDisplayLabel(state.timer.label) : null;

  return (
    <dialog
      ref={dialogRef}
      className={styles['dialog']}
      role="alertdialog"
      aria-labelledby="times-up-title"
      aria-describedby="times-up-details"
      data-testid="times-up"
      onClose={() => {
        // Closed by something other than Stop/+1 min while still ringing: reopen so Stop stays reachable.
        if (timer.getSnapshot().state.status === 'ringing') {
          dialogRef.current?.showModal();
          stopRef.current?.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        stop();
      }}
    >
      {ringing ? (
        <div className={styles['body']}>
          <span className={styles['ring']} aria-hidden="true" />
          <h2 id="times-up-title" className={styles['title']}>
            Time&apos;s up
          </h2>
          <div id="times-up-details" className={styles['details']}>
            {label === null ? null : <p className={styles['label']}>{label}</p>}
            {lateRing === null ? null : (
              <p className={styles['ended']}>Ended at {formatClockTime(lateRing.endedAtMs)}</p>
            )}
          </div>
          {audioStatus === 'locked' ? (
            <p className={styles['hint']} data-testid="audio-locked-hint">
              Click anywhere to turn on sound
            </p>
          ) : null}
          <div className={styles['actions']}>
            <button ref={stopRef} type="button" className={styles['primary']} onClick={stop}>
              Stop
            </button>
            <button type="button" className={styles['secondary']} onClick={addMinute}>
              +1 min
            </button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
