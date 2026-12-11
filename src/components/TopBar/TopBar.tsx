import type { Ref } from 'react';
import { StatusChips } from './StatusChips';
import styles from './TopBar.module.css';

/** Page header: app name (plain text; the h1 is the timer label), status chips and the Settings button. */
export function TopBar({
  onOpenSettings,
  settingsButtonRef,
}: {
  readonly onOpenSettings: () => void;
  /** So the dialog can return focus here on close. */
  readonly settingsButtonRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <header className={styles['bar']}>
      <span className={styles['name']}>Chronograph</span>
      <StatusChips />
      <button
        ref={settingsButtonRef}
        type="button"
        className={styles['settings']}
        aria-haspopup="dialog"
        onClick={onOpenSettings}
      >
        Settings
      </button>
    </header>
  );
}
