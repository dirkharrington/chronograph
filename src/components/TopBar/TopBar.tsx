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
        title="Settings"
        onClick={onOpenSettings}
      >
        <svg
          className={styles['cog']}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="12" cy="12" r="3" />
          <circle cx="12" cy="12" r="6.5" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
        </svg>
        <span className={styles['srOnly']}>Settings</span>
      </button>
    </header>
  );
}
