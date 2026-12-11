import { useEffect, useRef, useState } from 'react';
import { useLayout } from '../../theme/breakpoints';
import { useRecents } from '../../recents/useRecents';
import { PresetChips } from './PresetChips';
import { RecentsGrid } from './RecentsGrid';
import { RecentsSheet } from './RecentsSheet';
import styles from './Recents.module.css';

/** Heading `Recent`, then: empty -> PresetChips + hint; phone -> RecentsSheet around the grid; otherwise the grid. */
export function RecentsArea() {
  const { items } = useRecents();
  const phone = useLayout() === 'phone';
  const [open, setOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The heading element can be replaced by the re-render that follows a delete (sheet -> empty), so focus it afterwards.
  const wantHeadingFocus = useRef(false);
  const focusHeading = () => {
    wantHeadingFocus.current = true;
  };
  useEffect(() => {
    if (wantHeadingFocus.current) {
      wantHeadingFocus.current = false;
      headingRef.current?.focus();
    }
  });
  const focusTimer = () =>
    document.querySelector<HTMLElement>('section[aria-labelledby="timer-label"]')?.focus();

  const grid = <RecentsGrid focusHeading={focusHeading} />;
  let body;
  if (items.length === 0) {
    body = (
      <>
        <h2 id="recents-heading" ref={headingRef} tabIndex={-1} className={styles.heading}>
          Recent
        </h2>
        <PresetChips onStarted={focusTimer} />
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
      >
        {grid}
      </RecentsSheet>
    );
  } else {
    body = (
      <>
        <h2 id="recents-heading" ref={headingRef} tabIndex={-1} className={styles.heading}>
          Recent
        </h2>
        {grid}
      </>
    );
  }
  return (
    <section aria-labelledby="recents-heading" className={styles.area}>
      {body}
    </section>
  );
}
