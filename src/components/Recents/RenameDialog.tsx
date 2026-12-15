import { useEffect, useRef, useState, type FormEvent } from 'react';
import { checkLabel, formatDuration, MAX_INPUT_CODE_UNITS } from '../../domain/duration';
import { recentKey, type RecentCard } from '../../domain/recents';
import { useRecents } from '../../recents/useRecents';
import { PARSE_MESSAGES } from '../CommandBar/ParsePreview';
import styles from './Recents.module.css';

/** Where focus goes once the dialog has closed: the card with this id, the card with this merge key, or the heading. */
export type RenameFocus =
  | { readonly kind: 'id'; readonly id: string }
  | { readonly kind: 'key'; readonly key: string }
  | { readonly kind: 'heading' };

/** The chip format: "tea · 4 min", or "4 min" with no name. */
function chipText(label: string | null, durationSeconds: number): string {
  const length = formatDuration(durationSeconds);
  return label === null ? length : `${label} · ${length}`;
}

/**
 * Modal "Rename timer" dialog for one card. Native `<dialog>` opened with showModal(), so Esc, the focus trap and
 * `dialog[open]` (which the global shortcuts treat as modal) come for free. Mounted only while a card is being renamed.
 */
export function RenameDialog({
  id,
  onDone,
}: {
  readonly id: string;
  readonly onDone: (focus: RenameFocus) => void;
}) {
  const recents = useRecents();
  const { items } = recents;
  const card: RecentCard | undefined = items.find((item) => item.id === id);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(() => (card as RecentCard).label ?? '');
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current as HTMLDialogElement; // always mounted
    dialog.showModal();
    const input = inputRef.current as HTMLInputElement;
    input.focus();
    input.select();
  }, []);

  // The card left the list in another tab (deleted, merged away or pushed off by pins).
  const gone = card === undefined;
  useEffect(() => {
    if (gone) onDone({ kind: 'heading' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when the card leaves the list
  }, [gone]);

  if (card === undefined) return null;

  const checked = checkLabel(value);
  const time = formatDuration(card.durationSeconds);
  let hint: string;
  if (!checked.ok) {
    hint = PARSE_MESSAGES[checked.error];
  } else {
    const key = recentKey({ label: checked.label, durationSeconds: card.durationSeconds });
    const other = items.find((item) => item.id !== id && recentKey(item) === key);
    if (other !== undefined) {
      hint = `Matches another card, ${chipText(other.label, other.durationSeconds)}. Saving merges them.`;
    } else {
      hint =
        checked.label === null ? `${time}, no name` : chipText(checked.label, card.durationSeconds);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const result = checkLabel(value);
    if (!result.ok) {
      setInvalid(true);
      inputRef.current?.focus();
      return;
    }
    const outcome = recents.rename(id, result.label);
    // Unmounting closes the dialog in the same render that drops a merged card, so it is not mistaken for a deletion.
    onDone(
      outcome === 'unchanged'
        ? { kind: 'id', id }
        : {
            kind: 'key',
            key: recentKey({
              label: result.label,
              durationSeconds: (card as RecentCard).durationSeconds,
            }),
          },
    );
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="rename-title"
      onClose={() => onDone({ kind: 'id', id })}
    >
      <form className={styles.renameForm} onSubmit={onSubmit}>
        <h2 id="rename-title" className={styles.renameTitle}>
          Rename timer
        </h2>
        <label htmlFor="rename-input" className={styles.fieldLabel}>
          Name
        </label>
        <input
          ref={inputRef}
          id="rename-input"
          type="text"
          className={styles.field}
          value={value}
          maxLength={MAX_INPUT_CODE_UNITS}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="done"
          aria-describedby="rename-time rename-hint"
          aria-invalid={invalid ? 'true' : undefined}
          onChange={(event) => {
            setValue(event.target.value);
            setInvalid(false);
          }}
        />
        <p id="rename-time" className={styles.renameNote}>{`The time stays ${time}.`}</p>
        <p
          id="rename-hint"
          className={invalid ? `${styles.renameNote} ${styles.invalid}` : styles.renameNote}
        >
          {hint}
        </p>
        <div className={styles.renameButtons}>
          <button type="submit" className={styles.button}>
            Save
          </button>
          <button
            type="button"
            className={styles.button}
            onClick={() => dialogRef.current?.close()}
          >
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
