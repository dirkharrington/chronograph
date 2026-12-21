/* eslint-disable @typescript-eslint/unbound-method -- service methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useServices } from '../../app/services';
import { toDisplayLabel } from '../../domain/duration';
import { ringingTimers, timerNames } from '../../domain/timerSet';
import { useTimerActions, useTimers } from '../../timer/useTimer';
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
 * Modal alert shown while any timer is ringing. Esc (the dialog's cancel event) means Stop, never a bare close: with one
 * row it stops that timer, with several only the row that has focus.
 * "Ended at" appears exactly when the controller reports a late ring (view.lateRing, contract 1.7.0): a ring that
 * started more than 60 s after its end (reload, device sleep, adopted from another tab). Never inferred here.
 * One row looks exactly as it always did; several list each timer with its own Stop and +1 min (design 3.17.8).
 */
export function TimesUpAlert() {
  const { timers } = useTimers();
  const { stop, stopRinging, addMinute } = useTimerActions();
  const { audio, timer } = useServices();
  const audioStatus = useSyncExternalStore(audio.subscribe, audio.getStatus);

  const rows = ringingTimers(timers);
  const names = timerNames(timers);
  const ringing = rows.length > 0;
  const several = rows.length > 1;

  const dialogRef = useRef<HTMLDialogElement>(null);
  const stopRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<Element | null>(null);
  // True while the latest Esc keydown was an auto-repeat: the cancel that follows it stops nothing (design 3.17.8).
  const escRepeatRef = useRef(false);
  const lastActionRef = useRef<'stopped' | 'extended'>('stopped');
  const prevRowsRef = useRef<ReadonlyMap<string, string>>(new Map());
  const [announcement, setAnnouncement] = useState('');

  // The alert's own live region: the page's is inert behind the modal.
  useEffect(() => {
    const before = prevRowsRef.current;
    const now = new Map(rows.map((row) => [row.id, names.get(row.id) as string]));
    prevRowsRef.current = now;
    if (before.size === 0 || now.size === 0) {
      setAnnouncement('');
      return;
    }
    const joined = [...now].find(([id]) => !before.has(id));
    if (joined !== undefined) {
      setAnnouncement(`${joined[1]}: time's up. ${now.size} timers finished.`);
      return;
    }
    // The ids changed and none joined, so one left.
    const left = [...before].find(([id]) => !now.has(id))!;
    const rest = now.size === 1 ? [...now.values()][0] : `${now.size} timers`;
    const what = lastActionRef.current === 'stopped' ? 'stopped' : 'given one more minute';
    setAnnouncement(`${left[1]} ${what}. ${rest} still ringing.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the ids; names only change with them
  }, [rows.map((row) => row.id).join(',')]);

  /** Moves focus to the next row's Stop, else the previous one, before row `id` leaves (the last one just closes). */
  function moveFocusFrom(id: string): void {
    const index = rows.findIndex((row) => row.id === id);
    const target = rows[index + 1] ?? rows[index - 1];
    if (target === undefined) return;
    dialogRef.current?.querySelector<HTMLElement>(`[data-timer-id="${target.id}"] button`)?.focus();
  }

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

  // A row that leaves takes its focused button with it; keep focus in the alert, on the first Stop.
  const rowKey = rows.map((row) => row.id).join(',');
  useEffect(() => {
    const dialog = dialogRef.current as HTMLDialogElement;
    if (rowKey !== '' && !dialog.contains(document.activeElement)) stopRef.current?.focus();
  }, [rowKey]);

  const first = rows[0];
  const label = first === undefined ? null : toDisplayLabel(first.state.timer.label);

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
        if (timer.getSnapshot().timers.some((view) => view.state.status === 'ringing')) {
          dialogRef.current?.showModal();
          stopRef.current?.focus();
        }
      }}
      onKeyDownCapture={(event) => {
        if (event.key !== 'Escape') return;
        escRepeatRef.current = event.repeat;
        // No close request for a repeat: the browser skips cancel when the keydown is prevented.
        if (event.repeat) event.preventDefault();
      }}
      onCancel={(event) => {
        if (event.cancelable) event.preventDefault();
        // A held Esc stops nothing past its first press; a non-cancelable cancel is undone by onClose.
        if (escRepeatRef.current) return;
        // With several rows Esc stops only the one that has focus, so one Esc never silences everything.
        const focused = document.activeElement
          ?.closest('[data-timer-id]')
          ?.getAttribute('data-timer-id');
        lastActionRef.current = 'stopped';
        for (const row of several ? rows.filter((item) => item.id === focused) : rows) {
          moveFocusFrom(row.id);
          stop(row.id);
        }
      }}
    >
      {first === undefined ? null : (
        <div className={styles['body']}>
          <span className={styles['ring']} aria-hidden="true" />
          <h2 id="times-up-title" className={styles['title']}>
            Time&apos;s up
          </h2>
          {several ? (
            <p id="times-up-details" className={styles['label']}>
              {rows.length} timers finished
            </p>
          ) : (
            <div id="times-up-details" className={styles['details']}>
              {label === null ? null : <p className={styles['label']}>{label}</p>}
              {first.lateRing === null ? null : (
                <p className={styles['ended']}>
                  Ended at {formatClockTime(first.lateRing.endedAtMs)}
                </p>
              )}
            </div>
          )}
          {audioStatus === 'locked' ? (
            <p className={styles['hint']} data-testid="audio-locked-hint">
              Click anywhere to turn on sound
            </p>
          ) : null}
          {several ? (
            <>
              <ul className={styles['rows']}>
                {rows.map((row, index) => {
                  const name = names.get(row.id)!;
                  return (
                    <li
                      key={row.id}
                      className={styles['row']}
                      data-testid="times-up-row"
                      data-timer-id={row.id}
                    >
                      <span className={styles['rowName']}>{name}</span>
                      {row.lateRing === null ? null : (
                        <span className={styles['ended']}>
                          Ended at {formatClockTime(row.lateRing.endedAtMs)}
                        </span>
                      )}
                      <span className={styles['actions']}>
                        <button
                          ref={index === 0 ? stopRef : undefined}
                          type="button"
                          className={styles['primary']}
                          onClick={() => {
                            lastActionRef.current = 'stopped';
                            moveFocusFrom(row.id);
                            stop(row.id);
                          }}
                        >
                          Stop <span className={styles['srOnly']}>{name}</span>
                        </button>
                        <button
                          type="button"
                          className={styles['secondary']}
                          onClick={() => {
                            lastActionRef.current = 'extended';
                            moveFocusFrom(row.id);
                            addMinute(row.id);
                          }}
                        >
                          +1 min <span className={styles['srOnly']}>{name}</span>
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
              <button
                type="button"
                className={styles['secondary']}
                onClick={() => {
                  stopRinging(rows.map((row) => row.id));
                }}
              >
                Stop all
              </button>
            </>
          ) : (
            <div className={styles['actions']}>
              <button
                ref={stopRef}
                type="button"
                className={styles['primary']}
                onClick={() => {
                  stop(first.id);
                }}
              >
                Stop
              </button>
              <button
                type="button"
                className={styles['secondary']}
                onClick={() => {
                  addMinute(first.id);
                }}
              >
                +1 min
              </button>
            </div>
          )}
          {/* A span, not a p: one row keeps exactly today's paragraphs. */}
          <span className={styles['srOnly']} aria-live="polite">
            {announcement}
          </span>
        </div>
      )}
    </dialog>
  );
}
