export const MAX_INPUT_LENGTH = 80;
/**
 * 2 * MAX_INPUT_LENGTH UTF-16 code units: no string over 160 code units can be 80 code points or fewer, so
 * `parseDuration` rejects longer input in O(1), before any regex or code-point scan.
 */
export const MAX_INPUT_CODE_UNITS = 160;
export const MAX_LABEL_LENGTH = 40;
export const MIN_SECONDS = 1;
export const MAX_SECONDS = 86_400;

export type ParseError =
  'empty' | 'input-too-long' | 'no-duration' | 'zero' | 'too-long' | 'label-too-long';

export type ParseResult =
  { ok: true; seconds: number; label: string | null } | { ok: false; error: ParseError };

// All patterns are anchored or single-pass, with no nested quantifiers (linear time).
const NUMBER = /^\d{1,6}(?:\.\d{1,3})?$/;
const CLOCK = /^(\d{1,6}):(\d{2})(?::(\d{2}))?$/;
const UNIT = /^(?:h|hr|hrs|hours?|m|mins?|minutes?|s|secs?|seconds?)$/;
const PIECES = /\d+(?:\.\d+)?|[^\d]+/gu;

// Seconds per unit, indexed by rank: 0 = hours, 1 = minutes, 2 = seconds.
const RANK_SECONDS = [3600, 60, 1] as const;

function rankOf(unit: string): number {
  const c = unit.charAt(0);
  return c === 'h' ? 0 : c === 'm' ? 1 : 2;
}

/** Unrounded seconds if `tokens` (lower-case, whitespace-split) form a duration, else null. */
function durationSeconds(tokens: readonly string[]): number | null {
  const only = tokens.length === 1 ? (tokens[0] as string) : null;
  if (only !== null) {
    const clock = CLOCK.exec(only);
    if (clock) {
      const mid = Number(clock[2]);
      const sec = Number(clock[3] ?? '0');
      if (mid > 59 || sec > 59) return null;
      const lead = Number(clock[1]);
      return clock[3] === undefined ? lead * 60 + mid : lead * 3600 + mid * 60 + sec;
    }
    if (NUMBER.test(only)) return Number(only) * 60;
  }

  // Split glued forms such as "4m30s" or "1h30" into numbers and unit words.
  const pieces = tokens.flatMap((t) => Array.from(t.matchAll(PIECES), (m) => m[0]));
  let total = 0;
  let lastRank = -1;
  let i = 0;
  while (i < pieces.length) {
    const value = pieces[i] as string;
    const unit = pieces[i + 1];
    if (!NUMBER.test(value)) return null;
    if (unit === undefined) {
      // trailing bare number: the next smaller unit after the last part
      if (lastRank < 0 || lastRank >= 2) return null;
      return total + Number(value) * (RANK_SECONDS[lastRank + 1] as number);
    }
    if (!UNIT.test(unit)) return null;
    const rank = rankOf(unit);
    if (rank <= lastRank) return null;
    lastRank = rank;
    total += Number(value) * (RANK_SECONDS[rank] as number);
    i += 2;
  }
  return total;
}

// Well-formed emoji tag sequence (subdivision flag) | any control or format character. Bounded repetition, linear.
const STRIP = /(\u{1F3F4}[\u{E0030}-\u{E0039}\u{E0061}-\u{E007A}]{1,7}\u{E007F})|[\p{Cc}\p{Cf}]/gu;
const ZWJ = '\u200D';

/** Keeps a ZWJ only with a character that is neither a space nor another ZWJ on both sides (single pass). */
function dropLooseJoiners(text: string): string {
  const chars = Array.from(text);
  const joins = (c: string | undefined): boolean => c !== undefined && c !== ' ' && c !== ZWJ;
  return chars.filter((c, i) => c !== ZWJ || (joins(chars[i - 1]) && joins(chars[i + 1]))).join('');
}

export function normaliseLabel(raw: string): string | null {
  const stripped = raw
    .replace(/\s+/gu, ' ')
    .replace(STRIP, (match, tagSequence: string | undefined) =>
      tagSequence !== undefined || match === ZWJ ? match : '',
    );
  const cleaned = dropLooseJoiners(stripped).replace(/\s+/gu, ' ').trim();
  return cleaned === '' ? null : cleaned;
}

/** A subset of ParseError, so the command bar's messages apply unchanged. */
export type LabelError = 'input-too-long' | 'label-too-long';
export type LabelCheck =
  | { readonly ok: true; readonly label: string | null }
  | { readonly ok: false; readonly error: LabelError };

/**
 * The command bar's label rules for a name typed on its own (the Rename field). Reads no duration:
 * "5m" and "tea 4m" are names here. Linear time, never throws.
 */
export function checkLabel(raw: string): LabelCheck {
  if (raw.length > MAX_INPUT_CODE_UNITS) return { ok: false, error: 'input-too-long' };
  if (Array.from(raw).length > MAX_INPUT_LENGTH) return { ok: false, error: 'input-too-long' };
  const label = normaliseLabel(raw);
  if (label !== null && Array.from(label).length > MAX_LABEL_LENGTH) {
    return { ok: false, error: 'label-too-long' };
  }
  return { ok: true, label };
}

/** Label made safe for display outside React text (document.title, system notifications). */
export function toDisplayLabel(raw: string | null): string | null {
  if (raw === null) return null;
  let bounded = raw.slice(0, MAX_INPUT_CODE_UNITS);
  const last = bounded.charCodeAt(bounded.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) bounded = bounded.slice(0, -1);
  const label = normaliseLabel(bounded);
  if (label === null) return null;
  const points = Array.from(label);
  if (points.length <= MAX_LABEL_LENGTH) return label;
  return normaliseLabel(`${points.slice(0, MAX_LABEL_LENGTH - 1).join('')}\u2026`);
}

function codePointLength(s: string): number {
  return Array.from(s).length;
}

/**
 * A split is rejected when the label would itself be a duration ("5m 1h", "30s 10"),
 * which keeps two competing durations from silently becoming a label.
 */
function labelIsDuration(label: readonly string[]): boolean {
  return label.length > 0 && durationSeconds(label) !== null;
}

export function parseDuration(input: string): ParseResult {
  if (input.length > MAX_INPUT_CODE_UNITS) return { ok: false, error: 'input-too-long' };
  if (codePointLength(input) > MAX_INPUT_LENGTH) return { ok: false, error: 'input-too-long' };
  const trimmed = input.trim();
  if (trimmed === '') return { ok: false, error: 'empty' };
  const original = trimmed.split(/\s+/u);
  const tokens = original.map((t) => t.toLowerCase());

  let raw: number | null = null;
  let label: readonly string[] = [];
  // Suffixes first, longest to shortest; then prefixes.
  for (let start = 0; start < tokens.length && raw === null; start += 1) {
    const found = durationSeconds(tokens.slice(start));
    if (found !== null && !labelIsDuration(tokens.slice(0, start))) {
      raw = found;
      label = original.slice(0, start);
    }
  }
  for (let end = tokens.length - 1; end > 0 && raw === null; end -= 1) {
    const found = durationSeconds(tokens.slice(0, end));
    if (found !== null && !labelIsDuration(tokens.slice(end))) {
      raw = found;
      label = original.slice(end);
    }
  }
  if (raw === null) return { ok: false, error: 'no-duration' };

  const seconds = Math.round(raw);
  if (seconds < MIN_SECONDS) return { ok: false, error: 'zero' };
  if (seconds > MAX_SECONDS) return { ok: false, error: 'too-long' };
  const text = normaliseLabel(label.join(' '));
  if (text !== null && codePointLength(text) > MAX_LABEL_LENGTH) {
    return { ok: false, error: 'label-too-long' };
  }
  return { ok: true, seconds, label: text };
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0 s';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const parts: string[] = [];
  if (h > 0) parts.push(`${h} h`);
  if (m > 0) parts.push(`${m} min`);
  if (s > 0 || parts.length === 0) parts.push(`${s} s`);
  return parts.join(' ');
}

export function formatClock(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0:00';
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const ss = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
