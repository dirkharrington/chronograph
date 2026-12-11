import { useLayoutEffect, useRef } from 'react';
import { useServices } from '../../app/services';
import { findBackground } from '../../assets/assets';
import { useSettings } from '../../settings/useSettings';
import styles from './Background.module.css';

/**
 * Decorative layer behind the page. "plain" (or an id the manifest doesn't know) shows the theme background colour; a
 * photo is applied through the CSSOM (`--bg-image`, `--bg-position`) so no inline style attribute reaches the markup,
 * with a scrim picked by the photo's tone to keep text readable.
 */
export function Background() {
  const { manifest } = useServices();
  const { settings } = useSettings();
  const photo = findBackground(manifest, settings.backgroundId);
  const layer = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = layer.current;
    if (el === null || photo === undefined) return;
    el.style.setProperty('--bg-image', `url(${JSON.stringify(photo.url)})`);
    el.style.setProperty('--bg-position', photo.objectPosition);
  }, [photo]);

  return (
    <div className={styles['root']} aria-hidden="true" data-testid="background">
      {photo === undefined ? null : (
        <>
          <div
            key={photo.id}
            ref={layer}
            className={styles['photo']}
            data-testid="background-photo"
          />
          <div
            className={`${styles['scrim']} ${styles[photo.tone === 'light' ? 'light' : 'dark']}`}
            data-testid="background-scrim"
          />
        </>
      )}
    </div>
  );
}
