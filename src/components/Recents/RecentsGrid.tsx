import { useEffect, useRef, useState } from 'react';
import { formatDuration, toDisplayLabel } from '../../domain/duration';
import { MAX_PINNED, recentKey } from '../../domain/recents';
import { useServices } from '../../app/services';
import { restartKeyShortcuts } from '../../input/shortcuts';
import { usePointerStartGuard } from '../../recents/pointerStartGuard';
import { useRecents } from '../../recents/useRecents';
import styles from './Recents.module.css';
import { RenameDialog, type RenameFocus } from './RenameDialog';

/** The `ol` of cards. After a delete, focus goes to the next card, else the previous one, else `focusHeading`. */
export function RecentsGrid({ focusHeading }: { focusHeading: () => void }) {
  const recents = useRecents();
  const altDigits = !useServices().device.altDigitsTaken;
  const { items } = recents;
  const allowStart = usePointerStartGuard();
  // The toggled card moves, which can drop focus in some browsers, so focus goes back to its button after the render.
  const focusAfter = useRef<string | null>(null);
  const renameFocus = useRef<RenameFocus | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  useEffect(() => {
    const id = focusAfter.current;
    focusAfter.current = null;
    if (id !== null) document.getElementById(`recent-pin-${id}`)?.focus();
    const after = renameFocus.current;
    renameFocus.current = null;
    if (after !== null) {
      const target =
        after.kind === 'id'
          ? items.find((item) => item.id === after.id)
          : after.kind === 'key'
            ? items.find((item) => recentKey(item) === after.key)
            : undefined;
      if (target === undefined) document.getElementById('recents-heading')?.focus();
      else document.getElementById(`recent-rename-${target.id}`)?.focus();
    }
  });
  const pinnedCount = items.filter((item) => item.pinned).length;

  function onTogglePin(id: string) {
    focusAfter.current = id;
    recents.togglePin(id);
  }

  function onRenameDone(focus: RenameFocus) {
    renameFocus.current = focus;
    setRenamingId(null);
  }

  function onDelete(index: number, id: string) {
    const neighbour = items[index + 1] ?? items[index - 1];
    if (neighbour === undefined) focusHeading();
    else document.getElementById(`recent-restart-${neighbour.id}`)?.focus();
    recents.remove(id);
  }

  return (
    <>
      <ol className={styles.grid}>
        {items.map((item, index) => {
          const label = toDisplayLabel(item.label);
          const length = formatDuration(item.durationSeconds);
          const name = label === null ? length : `${label}, ${length}`;
          return (
            <li
              key={item.id}
              className={styles.card}
              data-testid="recent-card"
              data-pinned={item.pinned ? 'true' : 'false'}
            >
              {/* index is 0..9 (at most 10 cards), so the value is never null */}
              <button
                type="button"
                id={`recent-restart-${item.id}`}
                className={styles.restart}
                aria-keyshortcuts={restartKeyShortcuts(index, altDigits) as string}
                onClick={() => {
                  // The second click of a double click may land on another card after the layout moved: ignore it.
                  if (allowStart()) recents.restart(index);
                }}
              >
                <span className={styles.srOnly}>Restart</span>{' '}
                {label !== null && <span className={styles.cardLabel}>{label}</span>}{' '}
                <span className={styles.cardTime}>{length}</span>
              </button>
              <div className={styles.actions}>
                <button
                  type="button"
                  id={`recent-rename-${item.id}`}
                  className={styles.rename}
                  title="Rename"
                  onClick={() => setRenamingId(item.id)}
                >
                  <svg
                    className={styles.pinIcon}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="M4 20h4L19 9l-4-4L4 16ZM13 7l4 4" />
                  </svg>
                  <span className={styles.srOnly}>{`Rename ${name}`}</span>
                </button>
                <button
                  type="button"
                  id={`recent-pin-${item.id}`}
                  className={styles.pin}
                  title={item.pinned ? 'Unpin' : 'Pin'}
                  onClick={() => onTogglePin(item.id)}
                >
                  <svg
                    className={styles.pinIcon}
                    viewBox="0 0 24 24"
                    fill={item.pinned ? 'currentColor' : 'none'}
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="M9 3h6l-1 6l3 3v2H7v-2l3-3ZM12 14v7" />
                  </svg>
                  <span
                    className={styles.srOnly}
                  >{`${item.pinned ? 'Unpin' : 'Pin'} ${name}`}</span>
                </button>
                <button
                  type="button"
                  className={styles.delete}
                  aria-label={`Delete ${name}`}
                  onClick={() => onDelete(index, item.id)}
                >
                  <span aria-hidden="true">×</span>
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      {renamingId !== null && <RenameDialog id={renamingId} onDone={onRenameDone} />}
      {pinnedCount === MAX_PINNED && (
        <p className={styles.hint}>
          All 10 places are pinned, so new timers aren&apos;t listed. Unpin one to make room.
        </p>
      )}
    </>
  );
}
