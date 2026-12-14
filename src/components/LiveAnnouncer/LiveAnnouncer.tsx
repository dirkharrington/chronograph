/* eslint-disable @typescript-eslint/unbound-method -- store and controller methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useSyncExternalStore } from 'react';
import type { Announcer } from './announcer';
import styles from './LiveAnnouncer.module.css';

/**
 * Visually hidden polite live region. The message is plain text inside a keyed span, so a repeated message remounts
 * and is announced again; nothing here is ever parsed as markup.
 */
export function LiveAnnouncer({ announcer }: { readonly announcer: Announcer }) {
  const { text, seq } = useSyncExternalStore(announcer.subscribe, announcer.getSnapshot);
  return (
    <div
      className={styles['region']}
      aria-live="polite"
      aria-atomic="true"
      data-testid="live-announcer"
    >
      {text === '' ? null : <span key={seq}>{text}</span>}
    </div>
  );
}
