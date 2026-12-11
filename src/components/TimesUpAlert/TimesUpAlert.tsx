/* eslint-disable @typescript-eslint/unbound-method -- service methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
 * "Ended at" appears only when the ring was already on at page load (a restored timer), not for a live ring.
 */
export function TimesUpAlert() {
  const { state } = useTimer();
  const { stop, addMinute } = useTimerActions();
  const { audio, timer } = useServices();
  const audioStatus = useSyncExternalStore(audio.subscribe, audio.getStatus);

  const ringing = state.status === 'ringing';
  const [restored, setRestored] = useState(ringing);
  if (!ringing && restored) setRestored(false);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const stopRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<Element | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current as HTMLDialogElement; // always mounted
    if (ringing) {
      returnFocusRef.current = document.activeElement;
      dialog.showModal();
      stopRef.current?.focus();
      return;
    }
    dialog.close(); // a no-op when already closed (first render)
    const back = returnFocusRef.current;
    returnFocusRef.current = null;
    if (back instanceof HTMLElement && back.isConnected) back.focus();
  }, [ringing]);

  const label = state.status === 'ringing' ? toDisplayLabel(state.timer.label) : null;
  const endedAtMs = state.status === 'ringing' ? state.endedAtMs : 0;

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
            {restored ? <p className={styles['ended']}>Ended at {formatClockTime(endedAtMs)}</p> : null}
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
