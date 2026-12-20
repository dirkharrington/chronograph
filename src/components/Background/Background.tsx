import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useServices } from '../../app/services';
import { findBackground, type BackgroundAsset } from '../../assets/assets';
import {
  msUntilNextRotation,
  rotationPhotoIds,
  shownBackgroundId,
} from '../../settings/backgroundRotation';
import { useSettings } from '../../settings/useSettings';
import styles from './Background.module.css';

/** One photo and its tone scrim inside one wrapper, so the pair fades together (design 2.1, B18). */
interface Layer {
  readonly n: number; // change counter: the React key, so a repeated photo is still a new layer
  readonly id: string;
}

function PhotoLayer({
  layer,
  photo,
  incoming,
  onFaded,
}: {
  readonly layer: Layer;
  readonly photo: BackgroundAsset;
  readonly incoming: boolean;
  readonly onFaded: () => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = el.current as HTMLDivElement; // always mounted
    node.style.setProperty('--bg-image', `url(${JSON.stringify(photo.url)})`);
    node.style.setProperty('--bg-position', photo.objectPosition);
  }, [photo]);
  // A native listener (not React's onAnimationEnd): the photo and scrim have no animation of their own, so the only
  // animationend that reaches the wrapper is its own fade.
  const wrapper = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = wrapper.current as HTMLDivElement;
    if (!incoming) return;
    node.addEventListener('animationend', onFaded);
    return () => {
      node.removeEventListener('animationend', onFaded);
    };
  }, [incoming, onFaded]);
  const tone = styles[photo.tone === 'light' ? 'light' : 'dark'];
  return (
    <div ref={wrapper} className={`${styles['layer']} ${incoming ? '' : styles['outgoing']}`}>
      <div
        ref={el}
        className={styles['photo']}
        data-testid={incoming ? 'background-photo' : undefined}
        data-background-id={layer.id}
      />
      <div
        className={`${styles['scrim']} ${tone}`}
        data-testid={incoming ? 'background-scrim' : undefined}
      />
    </div>
  );
}

/**
 * Decorative layer behind the page. "plain" (or an id the manifest doesn't know) shows the theme background colour; a
 * photo is applied through the CSSOM (`--bg-image`, `--bg-position`) so no inline style attribute reaches the markup,
 * with a scrim picked by the photo's tone to keep text readable.
 *
 * Rotation (B18, ADR 0008): while `settings.rotation` is set, one scheduler timeout per step (plus a wake listener)
 * recomputes the shown photo from the clock, in this component's own state, so a step never re-renders the countdown.
 */
export function Background() {
  const { manifest, clock, scheduler, visibility } = useServices();
  const { settings } = useSettings();
  const photoIds = useMemo(() => rotationPhotoIds(manifest), [manifest]);
  const { rotation } = settings;
  const interval = rotation?.intervalMinutes;
  const anchor = rotation?.anchorAtMs;
  const start = rotation?.startBackgroundId;
  const rotKey = rotation === null ? null : `${interval}:${anchor}:${start}`;

  const [rotState, setRotState] = useState<{ key: string | null; id: string }>(() => ({
    key: rotKey,
    id: shownBackgroundId(settings, photoIds, clock.now()),
  }));
  // Until the effect below has stored the id for the current rotation, compute it directly (no stale photo).
  const displayedId =
    rotation === null
      ? settings.backgroundId
      : rotState.key === rotKey
        ? rotState.id
        : shownBackgroundId(settings, photoIds, clock.now());

  // `layers` holds the photo on show plus the one it replaced, underneath, until the fade ends: at most two. With
  // reduced motion no fade ends, so the old one stays until the next change and CSS hides it.
  // An id the manifest doesn't know leaves no layer, so the plain theme colour shows.
  const [layers, setLayers] = useState<readonly Layer[]>(() => {
    const first = findBackground(manifest, displayedId);
    return first === undefined ? [] : [{ n: 1, id: first.id }];
  });
  // Layers are derived from `displayedId` during render, not in an effect, so no commit pairs a new id with old layers
  // (React discards this pass and renders again).
  const [seenId, setSeenId] = useState(displayedId);
  if (seenId !== displayedId) {
    setSeenId(displayedId);
    const incoming = findBackground(manifest, displayedId);
    setLayers((prev) => {
      if (incoming === undefined) return [];
      const top = prev[prev.length - 1];
      // A change before the last fade ended drops the older outgoing layer; only the current top stays underneath.
      return [...prev.slice(-1), { n: (top?.n ?? 0) + 1, id: incoming.id }];
    });
  }

  const backgroundId = settings.backgroundId;
  useLayoutEffect(() => {
    if (interval === undefined || anchor === undefined || start === undefined) return;
    const current = { intervalMinutes: interval, anchorAtMs: anchor, startBackgroundId: start };
    let handle = 0; // always set by arm() before anything can clear it
    const recompute = (): void => {
      const id = shownBackgroundId({ backgroundId, rotation: current }, photoIds, clock.now());
      setRotState((prev) => (prev.key === rotKey && prev.id === id ? prev : { key: rotKey, id }));
    };
    const arm = (): void => {
      handle = scheduler.setTimeout(
        () => {
          if (!visibility.isVisible()) return; // the wake handler catches up
          recompute();
          arm();
        },
        msUntilNextRotation(current, clock.now()),
      );
    };
    const stopWake = visibility.onWake(() => {
      scheduler.clearTimeout(handle);
      recompute();
      arm();
    });
    recompute();
    arm();
    return () => {
      stopWake();
      scheduler.clearTimeout(handle);
    };
  }, [interval, anchor, start, rotKey, backgroundId, photoIds, clock, scheduler, visibility]);

  // Called when the incoming layer's fade ends: the incoming photo now covers the outgoing one, so drop it.
  const onFaded = useCallback(() => {
    setLayers((prev) => (prev.length > 1 ? prev.slice(-1) : prev));
  }, []);
  const top = layers.length - 1;
  return (
    <div className={styles['root']} aria-hidden="true" data-testid="background">
      {layers.map((layer, i) => {
        const photo = findBackground(manifest, layer.id) as BackgroundAsset; // layers hold manifest photos only
        return (
          <PhotoLayer
            key={layer.n}
            layer={layer}
            photo={photo}
            incoming={i === top}
            onFaded={onFaded}
          />
        );
      })}
    </div>
  );
}
