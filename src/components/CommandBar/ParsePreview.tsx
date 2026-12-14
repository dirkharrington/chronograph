import {
  formatDuration,
  toDisplayLabel,
  type ParseError,
  type ParseResult,
} from '../../domain/duration';
import styles from './ParsePreview.module.css';

export const PREVIEW_ID = 'parse-preview';

export const PARSE_MESSAGES: Readonly<Record<ParseError, string>> = {
  empty: 'Type a name and a time, like tea 4m',
  'no-duration': 'Add a time, like 5m, 1:30 or 1h15',
  zero: 'Needs at least 1 second',
  'too-long': 'Up to 24 hours',
  'label-too-long': 'Name up to 40 characters',
  'input-too-long': "That's too long",
};

interface Props {
  readonly result: ParseResult;
  /** True after Enter was pressed on an invalid entry: the message is shown as an error. */
  readonly invalid: boolean;
}

/** Not a live region: the input's aria-describedby makes it read on focus. */
export function ParsePreview({ result, invalid }: Props) {
  let text: string;
  if (result.ok) {
    const length = formatDuration(result.seconds);
    const label = toDisplayLabel(result.label);
    text = label === null ? length : `${label} · ${length}`;
  } else {
    text = PARSE_MESSAGES[result.error];
  }
  return (
    <p
      id={PREVIEW_ID}
      data-testid="parse-preview"
      className={invalid ? `${styles.preview} ${styles.invalid}` : styles.preview}
    >
      {text}
    </p>
  );
}
