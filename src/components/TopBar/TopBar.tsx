import type { Ref } from 'react';
import { useFocusView } from '../../focus/useFocusView';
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
  const focusView = useFocusView();
  return (
    <header className={styles['bar']}>
      <span className={styles['name']}>Chronograph</span>
      <StatusChips />
      <button
        id="focus-view-enter"
        type="button"
        className={`${styles['iconButton']} ${styles['focusEnter']}`}
        title="Focus view (Alt+Shift+F)"
        aria-keyshortcuts="Alt+Shift+F"
        data-testid="focus-view-enter"
        onClick={() => {
          focusView.enter();
        }}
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
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </svg>
        <span className={styles['srOnly']}>Focus view</span>
      </button>
      <button
        ref={settingsButtonRef}
        type="button"
        className={styles['iconButton']}
        aria-haspopup="dialog"
        title="Settings"
        onClick={onOpenSettings}
      >
        <svg
          className={styles['cog']}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          focusable="false"
        >
          <path
            fillRule="evenodd"
            d="M10.34 4.17L10.54 1.60L13.46 1.60L13.66 4.17L16.36 5.29L18.32 3.61L20.39 5.68L18.71 7.64L19.83 10.34L22.40 10.54L22.40 13.46L19.83 13.66L18.71 16.36L20.39 18.32L18.32 20.39L16.36 18.71L13.66 19.83L13.46 22.40L10.54 22.40L10.34 19.83L7.64 18.71L5.68 20.39L3.61 18.32L5.29 16.36L4.17 13.66L1.60 13.46L1.60 10.54L4.17 10.34L5.29 7.64L3.61 5.68L5.68 3.61L7.64 5.29ZM12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7Z"
          />
        </svg>
        <span className={styles['srOnly']}>Settings</span>
      </button>
    </header>
  );
}
