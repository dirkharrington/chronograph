import type { Credit } from '../../assets/assets';
import styles from './SettingsDialog.module.css';

/** Only plain https links are rendered as anchors; anything else is dropped. */
function safeHref(url: string | null): string | null {
  return url !== null && /^https:\/\//i.test(url) ? url : null;
}

export function Credits({ credits }: { readonly credits: readonly Credit[] }) {
  return (
    <details className={styles['credits']}>
      <summary className={styles['summary']}>Credits</summary>
      <ul className={styles['creditList']}>
        {credits.map((c) => {
          const href = safeHref(c.sourceUrl);
          return (
            <li key={`${c.title}|${c.author}`} className={styles['credit']}>
              <span className={styles['creditTitle']}>{c.title}</span>
              <span className={styles['note']}>
                {' '}
                by {c.author} · {c.licence}
              </span>
              {href === null ? null : (
                <>
                  {' '}
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Source page for ${c.title}`}
                  >
                    Source
                  </a>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
