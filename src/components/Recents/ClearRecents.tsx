import { useEffect, useRef } from 'react';
import { useRecents } from '../../recents/useRecents';
import styles from './Recents.module.css';

/** The id of the "Clear" button, so focus can return to it after Cancel or Esc. */
export const CLEAR_BUTTON_ID = 'clear-recents';

/** The "Clear" button beside the Recent heading. The caller renders it only while there is something to clear. */
export function ClearRecents({ onOpen }: { readonly onOpen: () => void }) {
  return (
    <button
      id={CLEAR_BUTTON_ID}
      type="button"
      className={styles.clearButton}
      title="Clear recent timers"
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      Clear <span className={styles.srOnly}>recent timers</span>
    </button>
  );
}

/**
 * Confirmation for "Clear". A native modal `<dialog role="alertdialog">` (Esc, the focus trap and `dialog[open]`, which
 * the global shortcuts treat as modal, come for free), mounted only while confirming. Focus starts on Cancel, so an
 * accidental Enter or Space removes nothing.
 */
export function ClearRecentsDialog({ onDone }: { readonly onDone: (cleared: boolean) => void }) {
  // eslint-disable-next-line @typescript-eslint/unbound-method -- the hook's methods are closures that never use `this`
  const { clear } = useRecents();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    (dialogRef.current as HTMLDialogElement).showModal(); // always mounted
    (cancelRef.current as HTMLButtonElement).focus();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      role="alertdialog"
      className={styles.dialog}
      aria-labelledby="clear-recents-title"
      aria-describedby="clear-recents-text"
      onClose={() => onDone(false)}
    >
      <div className={styles.renameForm}>
        <h2 id="clear-recents-title" className={styles.renameTitle}>
          Clear recent timers?
        </h2>
        <p id="clear-recents-text" className={styles.renameNote}>
          This removes every recent timer that isn&apos;t pinned, in all open Chronograph tabs.
          Pinned timers, presets and a running timer stay. You can&apos;t undo this.
        </p>
        <div className={styles.renameButtons}>
          <button
            type="button"
            className={`${styles.button} ${styles.dangerButton}`}
            onClick={() => {
              clear();
              onDone(true);
            }}
          >
            Clear
          </button>
          <button
            ref={cancelRef}
            type="button"
            className={styles.button}
            onClick={() => dialogRef.current?.close()}
          >
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  );
}
