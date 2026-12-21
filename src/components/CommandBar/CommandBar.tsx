import { flushSync } from 'react-dom';
import {
  useId,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { MAX_INPUT_CODE_UNITS, parseDuration, type ParseResult } from '../../domain/duration';
import { focusTimer } from '../../timer/focusTimer';
import { useTimerActions } from '../../timer/useTimer';
import styles from './CommandBar.module.css';
import { ParsePreview, PREVIEW_ID } from './ParsePreview';

const TOO_LONG: ParseResult = { ok: false, error: 'input-too-long' };

function parse(text: string): ParseResult {
  // O(1) length pre-check before any scan; the parser repeats it.
  return text.length > MAX_INPUT_CODE_UNITS ? TOO_LONG : parseDuration(text);
}

/** Entry form: live preview, Enter starts (when valid), Esc clears and blurs. */
export function CommandBar() {
  const actions = useTimerActions();
  const inputId = useId();
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const result = useMemo(() => parse(text), [text]);

  const onChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setText(event.target.value);
    setInvalid(false);
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!result.ok) {
      setInvalid(true);
      return;
    }
    // flushSync, so the new timer's section is on the page when focus goes to it (design 3.17.6).
    const started = flushSync(() =>
      actions.start({ label: result.label, durationSeconds: result.seconds }),
    );
    // A refused start ('full') keeps the text and the focus; the message for it comes with B16i.
    if (started.status === 'full') return;
    setText('');
    setInvalid(false);
    focusTimer(started.id);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    setText('');
    setInvalid(false);
    event.currentTarget.blur();
  };

  return (
    <form aria-label="New timer" className={styles.bar} onSubmit={onSubmit} noValidate>
      <label htmlFor={inputId} className={styles.label}>
        Set a timer
      </label>
      <div className={styles.row}>
        <input
          id={inputId}
          className={styles.input}
          type="text"
          value={text}
          maxLength={MAX_INPUT_CODE_UNITS}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder="tea 4m"
          aria-describedby={PREVIEW_ID}
          aria-invalid={invalid ? true : undefined}
          onChange={onChange}
          onKeyDown={onKeyDown}
        />
        <button type="submit" className={styles.start}>
          Start timer
        </button>
      </div>
      <ParsePreview result={result} invalid={invalid} />
    </form>
  );
}
