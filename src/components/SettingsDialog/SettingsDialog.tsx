/* eslint-disable @typescript-eslint/unbound-method -- service methods are closures that never use `this`; useSyncExternalStore needs the stable references */
import { useEffect, useReducer, useRef, useSyncExternalStore, type RefObject } from 'react';
import { useServices } from '../../app/services';
import {
  DEFAULT_ROTATION_INTERVAL_MINUTES,
  ROTATION_INTERVALS_MINUTES,
  rotationPhotoIds,
  shownBackgroundId,
  startRotation,
} from '../../settings/backgroundRotation';
import type {
  ProgressDirection,
  RotationIntervalMinutes,
  ThemeSetting,
} from '../../settings/settingsStore';
import { useSettings } from '../../settings/useSettings';
import { Credits } from './Credits';
import { SoundCheck } from './SoundCheck';
import { KeyboardShortcuts } from './KeyboardShortcuts';
import { PresetsEditor } from './PresetsEditor';
import styles from './SettingsDialog.module.css';

const THEMES: readonly { readonly value: ThemeSetting; readonly label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

const INTERVAL_LABELS: Readonly<Record<RotationIntervalMinutes, string>> = {
  5: '5 min',
  15: '15 min',
  60: '1 hour',
};

const DIRECTIONS: readonly { readonly value: ProgressDirection; readonly label: string }[] = [
  { value: 'fill', label: 'Fill up' },
  { value: 'drain', label: 'Drain down' },
];

/**
 * Modal settings. Native `<dialog>` (focus trap, inert page, Esc). Every change saves at once. The panel is centred on
 * desktop and tablet and a bottom sheet on a phone; that is CSS only (MEDIA.phone).
 */
export function SettingsDialog({
  open,
  onClose,
  returnFocusRef,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  /** The Settings button: focus goes back here on close. */
  readonly returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current as HTMLDialogElement; // always mounted
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className={styles['dialog']}
      aria-labelledby="settings-title"
      data-testid="settings-dialog"
      // The native close event also fires for Esc, so this is what keeps the parent's `open` in step with the dialog.
      onClose={() => {
        onClose();
        returnFocusRef?.current?.focus();
      }}
    >
      {open ? <SettingsBody onClose={onClose} /> : null}
    </dialog>
  );
}

function SettingsBody({ onClose }: { readonly onClose: () => void }) {
  const { manifest, audio, notifier, announce, clock, device } = useServices();
  const { settings, update } = useSettings();
  const audioStatus = useSyncExternalStore(audio.subscribe, audio.getStatus);
  const [, refresh] = useReducer((n: number) => n + 1, 0);

  const permission = notifier.permission();
  const notificationsOn = settings.notificationsEnabled && permission === 'granted';
  const notificationsNote =
    permission === 'denied'
      ? 'Blocked in browser settings'
      : permission === 'unsupported'
        ? "Notifications aren't available in this browser"
        : null;

  const photoIds = rotationPhotoIds(manifest);
  const rotating = settings.rotation !== null;

  /** Starts or re-times rotation so the photo on screen stays (design 2.1). */
  function rotateEvery(minutes: RotationIntervalMinutes): void {
    const now = clock.now();
    const shown = shownBackgroundId(settings, photoIds, now);
    update({ rotation: startRotation(shown, photoIds, minutes, now) });
  }

  function toggleNotifications(): void {
    if (notificationsOn) {
      update({ notificationsEnabled: false });
      announce('Notifications off');
      return;
    }
    if (permission === 'denied' || permission === 'unsupported') return;
    // Called inside the click handler: browsers only show the permission prompt for a user gesture.
    void notifier.request().then((result) => {
      if (result === 'granted') {
        update({ notificationsEnabled: true });
        announce('Notifications on');
      } else {
        update({ notificationsEnabled: false });
        announce('Notifications blocked');
      }
      refresh();
    });
  }

  return (
    <div className={styles['body']}>
      <div className={styles['header']}>
        <h2 id="settings-title" className={styles['title']}>
          Settings
        </h2>
        <button type="button" className={styles['close']} onClick={onClose}>
          Close
        </button>
      </div>

      <fieldset className={styles['group']}>
        <legend className={styles['legend']}>Alarm sound</legend>
        {audioStatus === 'unsupported' ? (
          <p className={styles['note']}>Sound isn&apos;t available in this browser</p>
        ) : (
          <>
            <ul className={styles['list']}>
              {manifest.sounds.map((sound) => (
                <li key={sound.id} className={styles['soundRow']}>
                  <button
                    type="button"
                    className={styles['previewButton']}
                    title={`Preview ${sound.title}`}
                    onClick={() => void audio.preview(sound.id, settings.volume)}
                  >
                    <svg
                      className={styles['bell']}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" />
                      <path d="M10 21h4" />
                    </svg>
                    <span className={styles['srOnly']}>Preview {sound.title}</span>
                  </button>
                  <label className={styles['choice']}>
                    <input
                      type="radio"
                      name="sound"
                      className={styles['radio']}
                      value={sound.id}
                      checked={settings.soundId === sound.id}
                      onChange={() => update({ soundId: sound.id })}
                    />
                    <span className={styles['choiceText']}>{sound.title}</span>
                  </label>
                </li>
              ))}
            </ul>
            <div className={styles['volume']}>
              <label htmlFor="settings-volume" className={styles['volumeLabel']}>
                Volume
              </label>
              <input
                id="settings-volume"
                type="range"
                className={styles['range']}
                min={0}
                max={100}
                step={5}
                value={settings.volume}
                aria-valuetext={settings.volume === 0 ? '0%, alarm silent' : `${settings.volume}%`}
                onChange={(event) => {
                  const volume = Number(event.target.value);
                  update({ volume });
                  audio.setVolume(volume);
                }}
              />
              <output htmlFor="settings-volume" className={styles['value']}>
                {settings.volume}%
              </output>
            </div>
          </>
        )}
        <SoundCheck
          audioStatus={audioStatus}
          volume={settings.volume}
          notificationsEnabled={settings.notificationsEnabled}
          notifyPermission={permission}
          device={device}
        />
      </fieldset>

      <div className={styles['group']}>
        <button
          type="button"
          role="switch"
          aria-checked={notificationsOn}
          aria-disabled={notificationsNote === null ? undefined : true}
          aria-describedby={notificationsNote === null ? undefined : 'settings-notify-note'}
          className={styles['switch']}
          onClick={toggleNotifications}
        >
          <span>Notify me when time is up</span>
          <span className={styles['track']} aria-hidden="true" data-on={notificationsOn}>
            <span className={styles['thumb']} />
          </span>
        </button>
        {notificationsNote === null ? null : (
          <p id="settings-notify-note" className={styles['note']}>
            {notificationsNote}
          </p>
        )}
      </div>

      <fieldset className={styles['group']}>
        <legend className={styles['legend']}>Background</legend>
        <ul className={styles['tiles']}>
          {manifest.backgrounds.map((bg) => (
            <li key={bg.id}>
              <label className={styles['tile']} title={bg.title}>
                <input
                  type="radio"
                  name="background"
                  className={styles['tileInput']}
                  value={bg.id}
                  // While rotating, only the Rotate tile reads as selected; choosing a fixed tile turns rotation off.
                  checked={!rotating && settings.backgroundId === bg.id}
                  onChange={() => update({ backgroundId: bg.id, rotation: null })}
                />
                <img className={styles['thumb']} src={bg.thumbUrl} alt="" loading="lazy" />
                <span className={styles['srOnly']}>{bg.title}</span>
              </label>
            </li>
          ))}
          <li>
            <label className={styles['tile']}>
              <input
                type="radio"
                name="background"
                className={styles['tileInput']}
                value="plain"
                checked={!rotating && settings.backgroundId === 'plain'}
                onChange={() => update({ backgroundId: 'plain', rotation: null })}
              />
              <span className={styles['plain']}>Plain</span>
            </label>
          </li>
          {photoIds.length === 0 ? null : (
            <li>
              <label className={styles['tile']}>
                <input
                  type="radio"
                  name="background"
                  className={styles['tileInput']}
                  value="rotate"
                  checked={rotating}
                  onChange={() => rotateEvery(DEFAULT_ROTATION_INTERVAL_MINUTES)}
                />
                <span className={styles['plain']}>Rotate</span>
              </label>
            </li>
          )}
        </ul>
      </fieldset>

      {settings.rotation === null ? null : (
        <fieldset className={styles['group']}>
          <legend className={styles['legend']}>Change every</legend>
          <ul className={styles['themes']}>
            {ROTATION_INTERVALS_MINUTES.map((minutes) => (
              <li key={minutes}>
                <label className={styles['choice']}>
                  <input
                    type="radio"
                    name="rotation-interval"
                    className={styles['radio']}
                    value={minutes}
                    checked={settings.rotation?.intervalMinutes === minutes}
                    onChange={() => rotateEvery(minutes)}
                  />
                  <span className={styles['choiceText']}>{INTERVAL_LABELS[minutes]}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      <fieldset className={styles['group']}>
        <legend className={styles['legend']}>Theme</legend>
        <ul className={styles['themes']}>
          {THEMES.map((t) => (
            <li key={t.value}>
              <label className={styles['choice']}>
                <input
                  type="radio"
                  name="theme"
                  className={styles['radio']}
                  value={t.value}
                  checked={settings.theme === t.value}
                  onChange={() => update({ theme: t.value })}
                />
                <span className={styles['choiceText']}>{t.label}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <fieldset className={styles['group']}>
        <legend className={styles['legend']}>Progress bar</legend>
        <ul className={styles['themes']}>
          {DIRECTIONS.map((d) => (
            <li key={d.value}>
              <label className={styles['choice']}>
                <input
                  type="radio"
                  name="progress-direction"
                  className={styles['radio']}
                  value={d.value}
                  checked={settings.progressDirection === d.value}
                  onChange={() => update({ progressDirection: d.value })}
                />
                <span className={styles['choiceText']}>{d.label}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <PresetsEditor />

      <KeyboardShortcuts />

      <Credits credits={manifest.credits} />
    </div>
  );
}
