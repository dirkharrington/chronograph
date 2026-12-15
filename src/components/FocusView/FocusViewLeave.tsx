import { useFocusView } from '../../focus/useFocusView';
import styles from './FocusViewLeave.module.css';

/** The visible way out of focus view (design 3.14.4). Rendered by App only while focus view is on. */
export function FocusViewLeave() {
  const focusView = useFocusView();
  return (
    <button
      type="button"
      className={styles['leave']}
      title="Leave focus view (Esc)"
      aria-keyshortcuts="Escape Alt+Shift+F"
      data-testid="focus-view-leave"
      onClick={() => {
        focusView.leave();
      }}
    >
      <svg
        className={styles['icon']}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
      </svg>
      <span className={styles['srOnly']}>Leave focus view</span>
    </button>
  );
}
