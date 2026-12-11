import styles from './FramedNotice.module.css';

/** Shown instead of the app when it runs inside another page (design 3.12). Needs no services. */
export function FramedNotice({ href }: { readonly href: string }): React.JSX.Element {
  return (
    <main className={styles['page']} data-testid="framed-notice">
      <h1 className={styles['title']}>Chronograph</h1>
      <p className={styles['text']}>Chronograph can't run inside another page.</p>
      <a className={styles['link']} href={href} target="_blank" rel="noopener noreferrer">
        Open Chronograph
      </a>
    </main>
  );
}
