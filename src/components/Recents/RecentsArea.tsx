import { useEffect, useRef, useState } from 'react';
import { useLayout } from '../../theme/breakpoints';
import { useRecents } from '../../recents/useRecents';
import { focusTimer } from '../../timer/focusTimer';
import { CLEAR_BUTTON_ID, ClearRecents, ClearRecentsDialog } from './ClearRecents';
import { PresetChips } from './PresetChips';
import { RecentsGrid } from './RecentsGrid';
import { RecentsSheet } from './RecentsSheet';
import styles from './Recents.module.css';

/** PresetChips always first, then: empty -> heading `Recent` + hint; phone -> RecentsSheet around the grid; otherwise heading + grid. */
export function RecentsArea() {
  const { items, canClear } = useRecents();
  const phone = useLayout() === 'phone';
  const [open, setOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The heading element can be replaced by the re-render that follows a delete (sheet -> empty), so focus it afterwards.
  // The request remembers the list length; it only fires if the list then shrank, and any render clears it.
  const headingFocusFrom = useRef<number | null>(null);
  const focusHeading = () => {
    headingFocusFrom.current = items.length;
  };
  const [confirming, setConfirming] = useState(false);
  // Focus goes to the heading (after a clear, or when another tab emptied the list under an open dialog) or back to
  // the Clear button (Cancel, Esc). Both wait for the render that unmounts the dialog.
  const focusHeadingNow = useRef(false);
  const focusClearButton = useRef(false);
  const [staleCount, setStaleCount] = useState(0);
  const staleDialog = confirming && !canClear;
  if (staleDialog) {
    setConfirming(false);
    setStaleCount((n) => n + 1);
  }
  useEffect(() => {
    if (staleCount > 0) headingRef.current?.focus();
  }, [staleCount]);
  useEffect(() => {
    if (focusHeadingNow.current) {
      focusHeadingNow.current = false;
      headingRef.current?.focus();
    }
    if (focusClearButton.current) {
      focusClearButton.current = false;
      document.getElementById(CLEAR_BUTTON_ID)?.focus();
    }
  });
  const onDialogDone = (cleared: boolean) => {
    if (cleared) focusHeadingNow.current = true;
    else focusClearButton.current = true;
    setConfirming(false);
  };
  const clearButton = canClear ? <ClearRecents onOpen={() => setConfirming(true)} /> : null;
  useEffect(() => {
    const from = headingFocusFrom.current;
    headingFocusFrom.current = null;
    if (from !== null && items.length < from) headingRef.current?.focus();
  });
  const grid = <RecentsGrid focusHeading={focusHeading} />;
  let body;
  if (items.length === 0) {
    body = (
      <>
        <h2 id="recents-heading" ref={headingRef} tabIndex={-1} className={styles.heading}>
          Recent
        </h2>
        <p className={styles.hint}>Your last 10 timers will appear here</p>
      </>
    );
  } else if (phone) {
    body = (
      <RecentsSheet
        count={items.length}
        open={open}
        onToggle={() => setOpen((o) => !o)}
        headingRef={headingRef}
        action={clearButton}
      >
        {grid}
      </RecentsSheet>
    );
  } else {
    body = (
      <>
        <div className={styles.headingRow}>
          <h2 id="recents-heading" ref={headingRef} tabIndex={-1} className={styles.heading}>
            Recent
          </h2>
          {clearButton}
        </div>
        {grid}
      </>
    );
  }
  return (
    <section aria-labelledby="recents-heading" className={styles.area}>
      <PresetChips
        onStarted={(result) => {
          // A refused start leaves focus where it was; otherwise it goes to the timer's section (design 3.17.6).
          if (result.status !== 'full') focusTimer(result.id);
        }}
      />
      {body}
      {confirming && canClear ? <ClearRecentsDialog onDone={onDialogDone} /> : null}
    </section>
  );
}
