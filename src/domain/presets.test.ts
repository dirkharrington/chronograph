import { describe, expect, it } from 'vitest';
import { parseDuration } from './duration';
import {
  DEFAULT_PRESETS,
  MAX_PRESETS,
  addPreset,
  editPreset,
  presetText,
  removePreset,
} from './presets';
import type { SavedTimer } from './recents';

const freeze = (list: SavedTimer[]) => Object.freeze(list.map((p) => Object.freeze({ ...p })));
const mk = (n: number, label: string | null = null, durationSeconds = 60 + n): SavedTimer => ({
  id: `0b6a7c8d-1e2f-4a3b-8c9d-0e1f2a3b4c0${String(n)}`,
  label,
  durationSeconds,
});
const newId = () => 'ffffffff-1e2f-4a3b-8c9d-0e1f2a3b4c5d';

describe('addPreset', () => {
  it('appends with newId, without changing the input', () => {
    const list = freeze([mk(1)]);
    const out = addPreset(list, { label: 'tea', durationSeconds: 240 }, newId);
    expect(out).toEqual([mk(1), { id: newId(), label: 'tea', durationSeconds: 240 }]);
    expect(list).toHaveLength(1);
  });

  it('refuses a duplicate in any case', () => {
    const list = freeze([mk(1, 'tea', 240)]);
    expect(addPreset(list, { label: 'Tea', durationSeconds: 240 }, newId)).toBe('duplicate');
  });

  it('refuses at 8, and succeeds at 7', () => {
    const seven = freeze(Array.from({ length: 7 }, (_, i) => mk(i)));
    const spec = { label: 'new', durationSeconds: 999 };
    const eight = addPreset(seven, spec, newId);
    expect(eight).toHaveLength(MAX_PRESETS);
    expect(addPreset(eight as SavedTimer[], { label: 'x', durationSeconds: 5 }, newId)).toBe(
      'full',
    );
  });
});

describe('editPreset', () => {
  const list = freeze([mk(1, 'tea', 240), mk(2, 'eggs', 300)]);

  it('keeps id and position', () => {
    const out = editPreset(list, mk(2).id, { label: 'focus', durationSeconds: 3000 });
    expect(out).toEqual([mk(1, 'tea', 240), { ...mk(2), label: 'focus', durationSeconds: 3000 }]);
  });

  it("allows saving the same spec on itself, refuses another preset's", () => {
    expect(editPreset(list, mk(1).id, { label: 'TEA', durationSeconds: 240 })).toEqual([
      { ...mk(1), label: 'TEA', durationSeconds: 240 },
      mk(2, 'eggs', 300),
    ]);
    expect(editPreset(list, mk(2).id, { label: 'tea', durationSeconds: 240 })).toBe('duplicate');
  });
});

describe('removePreset', () => {
  const list = freeze([mk(1), mk(2)]);
  it('removes by id', () => expect(removePreset(list, mk(1).id)).toEqual([mk(2)]));
  it('returns the same list for an unknown id', () =>
    expect(removePreset(list, 'nope')).toBe(list));
});

describe('presetText', () => {
  it.each(['tea 4m', '25m', '1:30', '1h15', 'tea 5 5m', `${'😀'.repeat(40)} 5m`])(
    're-parses %s to the same preset',
    (input) => {
      const first = parseDuration(input);
      if (!first.ok) throw new Error('fixture must parse');
      const again = parseDuration(
        presetText({ label: first.label, durationSeconds: first.seconds }),
      );
      expect(again).toEqual(first);
    },
  );
});

describe('DEFAULT_PRESETS', () => {
  it('are 1, 3, 5, 10 and 25 min, unlabelled, with UUID ids', () => {
    expect(DEFAULT_PRESETS.map((p) => p.durationSeconds)).toEqual([60, 180, 300, 600, 1500]);
    for (const p of DEFAULT_PRESETS) {
      expect(p.label).toBeNull();
      expect(p.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    }
  });
});
