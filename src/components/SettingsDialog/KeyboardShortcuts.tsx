import { useServices } from '../../app/services';
import styles from './SettingsDialog.module.css';

/** The "Keyboard shortcuts" list in Settings (design 2.3, B8). Static text, no live region. */
export function KeyboardShortcuts() {
  const { device } = useServices();
  const altDigits = !device.altDigitsTaken;
  return (
    <details className={styles['credits']} data-testid="keyboard-shortcuts">
      <summary className={styles['summary']}>Keyboard shortcuts</summary>
      <dl className={styles['shortcutList']}>
        <dt className={styles['shortcutKeys']}>
          <Kbds keys={['Alt', 'Shift', '1']} />
          {' to '}
          <Kbds keys={['9']} />
          {', '}
          <Kbds keys={['0']} />
        </dt>
        <dd className={styles['shortcutAction']}>Restart card 1 to 10. Pinned cards come first.</dd>
        {altDigits && (
          <>
            <dt className={styles['shortcutKeys']}>
              <Kbds keys={['Alt', '1']} />
              {' to '}
              <Kbds keys={['9']} />
              {', '}
              <Kbds keys={['0']} />
            </dt>
            <dd className={styles['shortcutAction']}>The same.</dd>
          </>
        )}
        <dt className={styles['shortcutKeys']}>
          <Kbds keys={['/']} />
          {' or start typing'}
        </dt>
        <dd className={styles['shortcutAction']}>Go to the new timer box.</dd>
        <dt className={styles['shortcutKeys']}>
          <Kbds keys={['Enter']} />
        </dt>
        <dd className={styles['shortcutAction']}>Start the timer you typed.</dd>
        <dt className={styles['shortcutKeys']}>
          <Kbds keys={['Space']} />
        </dt>
        <dd className={styles['shortcutAction']}>
          Pause or resume. With several timers, the one you&apos;re in.
        </dd>
        <dt className={styles['shortcutKeys']}>
          <Kbds keys={['Esc']} />
        </dt>
        <dd className={styles['shortcutAction']}>
          Stop the timer. With several timers, the one you&apos;re in. In focus view, leave focus
          view instead.
        </dd>
        <dt className={styles['shortcutKeys']}>
          <Kbds keys={['Alt', 'Shift', 'F']} />
        </dt>
        <dd className={styles['shortcutAction']}>
          Focus view: show only the timer and keep the screen on. The same keys leave it.
        </dd>
      </dl>
      <p className={styles['note']}>
        On a Mac, Alt is Option. Use the number keys above the letters, not the number pad. With a
        screen reader in browse mode, switch to focus mode if a key does nothing.
      </p>
    </details>
  );
}

/** Keys joined by "+", each in its own `kbd`. */
function Kbds({ keys }: { readonly keys: readonly string[] }) {
  return keys.map((key, i) => (
    <span key={key}>
      {i > 0 && '+'}
      <kbd className={styles['kbd']}>{key}</kbd>
    </span>
  ));
}
