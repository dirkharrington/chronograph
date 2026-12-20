import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { parseDuration, type ParseResult } from '../../domain/duration';
import { MAX_PRESETS, presetChipText, presetSpokenName, presetText } from '../../domain/presets';
import { recentKey, type SavedTimer } from '../../domain/recents';
import { usePresets } from '../../presets/usePresets';
import { PARSE_MESSAGES } from '../CommandBar/ParsePreview';
import styles from './SettingsDialog.module.css';

// A typing aid only, like the command bar's limit: parseDuration enforces the real limits (design 3.1).
const MAX_ENTRY_LENGTH = 160;
const NEW_FOCUS = 'new';

interface Verdict {
  readonly text: string;
  /** The entry can be saved. */
  readonly ok: boolean;
  readonly spec: { label: string | null; durationSeconds: number } | null;
}

/** The command bar's rules, plus "Already a preset" (another preset has the same merge key). */
function judge(
  value: string,
  items: readonly { id: string; label: string | null; durationSeconds: number }[],
  exceptId: string | null,
): Verdict {
  const result: ParseResult =
    value.trim() === '' ? { ok: false, error: 'empty' } : parseDuration(value);
  if (!result.ok) return { text: PARSE_MESSAGES[result.error], ok: false, spec: null };
  const spec = { label: result.label, durationSeconds: result.seconds };
  const key = recentKey(spec);
  // `exceptId` is the preset being edited, so saving it unchanged is not reported as a duplicate of itself.
  if (items.some((p) => p.id !== exceptId && recentKey(p) === key)) {
    return { text: 'Already a preset', ok: false, spec };
  }
  return { text: presetChipText(spec), ok: true, spec };
}

/** The "Presets" group of Settings (design 3.4a): rows with Edit and Remove, an Add form, Restore default presets. */
export function PresetsEditor() {
  const { items, isDefault, add, edit, remove, restoreDefaults } = usePresets();
  const [addValue, setAddValue] = useState('');
  const [addInvalid, setAddInvalid] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editInvalid, setEditInvalid] = useState(false);
  const addRef = useRef<HTMLInputElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const editButtons = useRef(new Map<string, HTMLButtonElement>());
  /** Where focus goes after the next render: a preset id (its Edit button) or NEW_FOCUS (the "New preset" input). */
  const focusAfter = useRef<string | null>(null);
  const full = items.length >= MAX_PRESETS;

  // The preset being edited vanished (another tab): its row is gone, so the edit is over; focus "New preset".
  const editVanished = editingId !== null && !items.some((p) => p.id === editingId);
  useEffect(() => {
    if (editVanished) addRef.current?.focus();
  }, [editVanished]);

  useEffect(() => {
    const target = focusAfter.current;
    focusAfter.current = null;
    if (target === NEW_FOCUS) addRef.current?.focus();
    else if (target !== null) editButtons.current.get(target)?.focus();
  });

  const addVerdict = judge(addValue, items, null);
  const addHint = full
    ? `Up to ${String(MAX_PRESETS)} presets. Remove one to add another.`
    : addVerdict.text;

  function submitAdd(): void {
    if (full) return;
    if (!addVerdict.ok || addVerdict.spec === null || add(addVerdict.spec) !== null) {
      setAddInvalid(true);
      return;
    }
    setAddValue('');
    setAddInvalid(false);
  }

  function startEdit(preset: SavedTimer): void {
    setEditingId(preset.id);
    setEditValue(presetText(preset));
    setEditInvalid(false);
  }

  useEffect(() => {
    if (editingId !== null) editInputRef.current?.focus();
  }, [editingId]);

  function closeEdit(id: string): void {
    setEditingId(null);
    focusAfter.current = id;
  }

  function saveEdit(id: string): void {
    const verdict = judge(editValue, items, id);
    if (!verdict.ok || verdict.spec === null || edit(id, verdict.spec) !== null) {
      setEditInvalid(true);
      return;
    }
    closeEdit(id);
  }

  function onEditKeyDown(event: KeyboardEvent<HTMLInputElement>, id: string): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      saveEdit(id);
    } else if (event.key === 'Escape') {
      // Cancels the edit only: without this the native dialog would close.
      event.preventDefault();
      event.stopPropagation();
      closeEdit(id);
    }
  }

  function removeRow(preset: SavedTimer, index: number): void {
    const neighbour = items[index + 1] ?? items[index - 1];
    focusAfter.current = neighbour === undefined ? NEW_FOCUS : neighbour.id;
    remove(preset.id);
  }

  return (
    <fieldset className={styles['group']}>
      <legend className={styles['legend']}>Presets</legend>
      {items.length === 0 ? <p className={styles['note']}>No presets. Add one below.</p> : null}
      <ul className={styles['presetList']}>
        {items.map((preset, index) => {
          const spoken = presetSpokenName(preset);
          const editing = editingId === preset.id;
          const editVerdict = judge(editValue, items, preset.id);
          return (
            <li key={preset.id} className={styles['presetRow']}>
              {editing ? (
                <>
                  <input
                    ref={editInputRef}
                    type="text"
                    className={styles['presetInput']}
                    aria-label={`Edit ${spoken}`}
                    aria-describedby="preset-edit-hint"
                    aria-invalid={editInvalid ? true : undefined}
                    maxLength={MAX_ENTRY_LENGTH}
                    autoComplete="off"
                    spellCheck={false}
                    value={editValue}
                    onChange={(event) => {
                      setEditValue(event.target.value);
                      setEditInvalid(false);
                    }}
                    onKeyDown={(event) => {
                      onEditKeyDown(event, preset.id);
                    }}
                  />
                  <button
                    type="button"
                    className={styles['button']}
                    onClick={() => {
                      saveEdit(preset.id);
                    }}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    className={styles['button']}
                    onClick={() => {
                      closeEdit(preset.id);
                    }}
                  >
                    Cancel
                  </button>
                  <p
                    id="preset-edit-hint"
                    className={
                      editInvalid ? `${styles['hint']} ${styles['invalid']}` : styles['hint']
                    }
                  >
                    {editVerdict.text}
                  </p>
                </>
              ) : (
                <>
                  <span className={styles['presetText']} title={presetChipText(preset)}>
                    {presetChipText(preset)}
                  </span>
                  <button
                    type="button"
                    className={styles['button']}
                    aria-label={`Edit ${spoken}`}
                    ref={(node) => {
                      if (node === null) editButtons.current.delete(preset.id);
                      else editButtons.current.set(preset.id, node);
                    }}
                    onClick={() => {
                      startEdit(preset);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className={styles['button']}
                    aria-label={`Remove ${spoken}`}
                    onClick={() => {
                      removeRow(preset, index);
                    }}
                  >
                    Remove
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>

      <form
        className={styles['presetForm']}
        onSubmit={(event) => {
          event.preventDefault();
          submitAdd();
        }}
      >
        <label htmlFor="preset-new" className={styles['presetLabel']}>
          New preset
        </label>
        <div className={styles['presetAdd']}>
          <input
            id="preset-new"
            ref={addRef}
            type="text"
            className={styles['presetInput']}
            aria-describedby="preset-new-hint"
            aria-disabled={full ? true : undefined}
            aria-invalid={addInvalid && !full ? true : undefined}
            readOnly={full}
            maxLength={MAX_ENTRY_LENGTH}
            autoComplete="off"
            spellCheck={false}
            value={addValue}
            onChange={(event) => {
              setAddValue(event.target.value);
              setAddInvalid(false);
            }}
          />
          <button
            type="submit"
            className={styles['button']}
            aria-disabled={full ? true : undefined}
          >
            Add preset
          </button>
        </div>
        <p
          id="preset-new-hint"
          className={
            addInvalid && !full ? `${styles['hint']} ${styles['invalid']}` : styles['hint']
          }
        >
          {addHint}
        </p>
      </form>

      {isDefault ? null : (
        <button
          type="button"
          className={styles['button']}
          onClick={() => {
            focusAfter.current = NEW_FOCUS;
            restoreDefaults();
          }}
        >
          Restore default presets
        </button>
      )}
    </fieldset>
  );
}
