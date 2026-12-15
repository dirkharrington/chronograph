import { useId, type ReactNode, type RefObject } from 'react';
import styles from './Recents.module.css';

/**
 * Phone presentation of the list: a disclosure (accordion pattern). The heading `h2#recents-heading` wraps the handle
 * button (aria-expanded/aria-controls); the list is `hidden` while closed, so it leaves the tab order and the
 * accessibility tree. No second dialog system, no swipe gesture.
 */
export function RecentsSheet({
  count,
  open,
  onToggle,
  headingRef,
  action,
  children,
}: {
  count: number;
  open: boolean;
  onToggle: () => void;
  headingRef: RefObject<HTMLHeadingElement | null>;
  /** The Clear button, first in the panel (so it is hidden with it while the sheet is closed); null when absent. */
  action: ReactNode;
  children: ReactNode;
}) {
  const panelId = useId();
  return (
    <>
      <h2 id="recents-heading" ref={headingRef} tabIndex={-1} className={styles.heading}>
        <button
          type="button"
          className={styles.handle}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
        >
          <span>{`Recent (${count})`}</span>
          <span aria-hidden="true">{open ? '▾' : '▴'}</span>
        </button>
      </h2>
      <div id={panelId} className={styles.sheet} hidden={!open}>
        {action === null ? null : <div className={styles.sheetAction}>{action}</div>}
        {children}
      </div>
    </>
  );
}
