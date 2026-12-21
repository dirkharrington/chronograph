import { describe, expect, it } from 'vitest';
import { manifest } from '../assets/assets';
import type { TimerState } from '../domain/timerMachine';
import type { RecentTimer } from '../domain/recents';
import type { StoredSettings } from '../settings/settingsStore';
import { DEFAULT_PRESETS } from '../domain/presets';
import {
  activeKey,
  displayKey,
  pinsKey,
  presetsKey,
  recentsKey,
  settingsKey,
  timersKey,
} from './keys';

const ID1 = '6f1c2d4e-8a9b-4c3d-9e2f-1a2b3c4d5e6f';
const ID2 = '0b6a7c8d-1e2f-4a3b-8c9d-0e1f2a3b4c5d';

const settingsPayload = {
  version: 1,
  soundId: 'chime',
  volume: 70,
  backgroundId: 'plain',
  theme: 'system',
  notificationsEnabled: false,
};
const item = (over: Record<string, unknown> = {}) => ({
  id: ID1,
  label: 'tea',
  durationSeconds: 240,
  lastUsedAtMs: 1000,
  ...over,
});
const recentsPayload = (items: unknown[]) => ({ version: 1, items });
const timer = { label: 'tea', durationSeconds: 240 };
const activePayload = (state: unknown, t: unknown = timer) => ({ version: 1, timer: t, state });

describe('settingsKey', () => {
  it('has the contract shape and falls back to manifest defaults', () => {
    expect(settingsKey.key).toBe('chronograph.settings');
    expect(settingsKey.currentVersion).toBe(1);
    expect(settingsKey.migrations).toEqual({});
    expect(settingsKey.fallback).toEqual({
      soundId: manifest.defaults.soundId,
      volume: 70,
      backgroundId: manifest.defaults.backgroundId,
      theme: 'system',
      notificationsEnabled: false,
    });
  });

  it('decodes into a new object holding known fields only', () => {
    const decoded = settingsKey.decode(settingsPayload);
    expect(decoded).toEqual({
      soundId: 'chime',
      volume: 70,
      backgroundId: 'plain',
      theme: 'system',
      notificationsEnabled: false,
    });
    expect(decoded).not.toBe(settingsPayload);
    expect(decoded).not.toHaveProperty('version');
  });

  it('encodes with the version and round-trips', () => {
    const value: StoredSettings = {
      soundId: 'soft-bell',
      volume: 0,
      backgroundId: 'mountain-lake',
      theme: 'dark',
      notificationsEnabled: true,
    };
    const encoded = settingsKey.encode(value);
    expect(encoded).toEqual({ version: 1, ...value });
    expect(settingsKey.decode(encoded)).toEqual(value);
  });

  it.each<[string, unknown]>([
    ['null', null],
    ['a string', 'x'],
    ['an array', []],
    ['an extra property', { ...settingsPayload, x: 1 }],
    [
      'a renamed property',
      Object.fromEntries(
        Object.entries(settingsPayload).map(([k, v]) => [k === 'theme' ? 'mode' : k, v]),
      ),
    ],
    ['a missing property', { ...settingsPayload, theme: undefined }],
    ['version 2', { ...settingsPayload, version: 2 }],
    ['a non-string sound id', { ...settingsPayload, soundId: 5 }],
    ['an empty sound id', { ...settingsPayload, soundId: '' }],
    ['a 41-character sound id', { ...settingsPayload, soundId: 'a'.repeat(41) }],
    ['an uppercase sound id', { ...settingsPayload, soundId: 'Chime' }],
    ['a trailing hyphen id', { ...settingsPayload, backgroundId: 'plain-' }],
    ['volume -1', { ...settingsPayload, volume: -1 }],
    ['volume 101', { ...settingsPayload, volume: 101 }],
    ['a fractional volume', { ...settingsPayload, volume: 1.5 }],
    ['a string volume', { ...settingsPayload, volume: '70' }],
    ['an unknown theme', { ...settingsPayload, theme: 'sepia' }],
    ['a numeric theme', { ...settingsPayload, theme: 1 }],
    ['a string flag', { ...settingsPayload, notificationsEnabled: 'yes' }],
  ])('rejects %s', (_name, payload) => {
    expect(settingsKey.decode(payload)).toBeNull();
  });

  it.each(['__proto__', 'constructor'])('rejects an own "%s" property', (name) => {
    const payload = JSON.parse(
      `{"version":1,"soundId":"chime","volume":70,"backgroundId":"plain","theme":"system","notificationsEnabled":false,"${name}":{"polluted":true}}`,
    ) as unknown;
    expect(settingsKey.decode(payload)).toBeNull();
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });
});

describe('recentsKey', () => {
  it('has the contract shape and an empty fallback', () => {
    expect(recentsKey.key).toBe('chronograph.recents');
    expect(recentsKey.currentVersion).toBe(1);
    expect(recentsKey.migrations).toEqual({});
    expect(recentsKey.fallback).toEqual([]);
  });

  it('decodes into new objects', () => {
    const raw = recentsPayload([
      item(),
      item({ id: ID2, label: null, durationSeconds: 90, lastUsedAtMs: 500 }),
    ]);
    const decoded = recentsKey.decode(raw);
    expect(decoded).toEqual([
      { id: ID1, label: 'tea', durationSeconds: 240, lastUsedAtMs: 1000 },
      { id: ID2, label: null, durationSeconds: 90, lastUsedAtMs: 500 },
    ]);
    expect(decoded?.[0]).not.toBe(raw.items[0]);
  });

  it('encodes with the version and round-trips', () => {
    const list: RecentTimer[] = [
      { id: ID1, label: 'tea', durationSeconds: 240, lastUsedAtMs: 1000 },
    ];
    expect(recentsKey.encode(list)).toEqual({ version: 1, items: list });
    expect(recentsKey.decode(recentsKey.encode(list))).toEqual(list);
    expect(recentsKey.decode(recentsKey.encode([]))).toEqual([]);
  });

  it('accepts ten items and rejects eleven', () => {
    const idAt = (i: number) => `${String(i).padStart(8, '0')}-1e2f-4a3b-8c9d-0e1f2a3b4c5d`;
    const items = (n: number) =>
      Array.from({ length: n }, (_v, i) =>
        item({ id: idAt(i), durationSeconds: i + 1, lastUsedAtMs: 100 - i }),
      );
    expect(recentsKey.decode(recentsPayload(items(10)))).toHaveLength(10);
    expect(recentsKey.decode(recentsPayload(items(11)))).toBeNull();
  });

  it.each<[string, unknown]>([
    ['null', null],
    ['an array', []],
    ['version 2', { version: 2, items: [] }],
    ['an extra property', { version: 1, items: [], x: 1 }],
    ['non-array items', { version: 1, items: {} }],
    ['a non-object item', recentsPayload(['x'])],
    ['an item extra property', recentsPayload([item({ x: 1 })])],
    ['a numeric id', recentsPayload([item({ id: 5 })])],
    ['a bad uuid', recentsPayload([item({ id: 'nope' })])],
    ['an empty label', recentsPayload([item({ label: '' })])],
    ['a numeric label', recentsPayload([item({ label: 5 })])],
    ['a 41-character label', recentsPayload([item({ label: 'a'.repeat(41) })])],
    ['a label over 80 code units', recentsPayload([item({ label: 'a'.repeat(81) })])],
    ['an unnormalised label', recentsPayload([item({ label: 'a  b' })])],
    ['a bidi label', recentsPayload([item({ label: 'te\u202Ea' })])],
    ['duration 0', recentsPayload([item({ durationSeconds: 0 })])],
    ['duration 86401', recentsPayload([item({ durationSeconds: 86_401 })])],
    ['a negative time', recentsPayload([item({ lastUsedAtMs: -1 })])],
    [
      'a time above the epoch limit',
      recentsPayload([item({ lastUsedAtMs: 8_640_000_000_000_001 })]),
    ],
    [
      'unsorted items',
      recentsPayload([item({ lastUsedAtMs: 1 }), item({ id: ID2, label: 'b', lastUsedAtMs: 2 })]),
    ],
  ])('rejects %s', (_name, payload) => {
    expect(recentsKey.decode(payload)).toBeNull();
  });

  it('accepts a label of 40 code points made of emoji and 7-code-point sequences', () => {
    const family = '\u{1F468}‍\u{1F469}‍\u{1F467}‍\u{1F466}';
    expect(
      recentsKey.decode(recentsPayload([item({ label: `${family}${'a'.repeat(33)}` })])),
    ).toHaveLength(1);
    expect(
      recentsKey.decode(recentsPayload([item({ label: `${family}${'a'.repeat(34)}` })])),
    ).toBeNull();
  });

  it('accepts equal times and keeps both entries with different merge keys', () => {
    const list = recentsKey.decode(recentsPayload([item(), item({ id: ID2, label: 'eggs' })]));
    expect(list).toHaveLength(2);
  });

  it('drops an older entry with a repeated id, keeping the newest', () => {
    const list = recentsKey.decode(
      recentsPayload([
        item({ lastUsedAtMs: 3 }),
        item({ label: 'eggs', durationSeconds: 90, lastUsedAtMs: 2 }),
      ]),
    );
    expect(list).toEqual([{ id: ID1, label: 'tea', durationSeconds: 240, lastUsedAtMs: 3 }]);
  });

  it('drops an older entry with the same merge key (case-insensitive label and duration)', () => {
    const list = recentsKey.decode(
      recentsPayload([
        item({ label: 'Tea', lastUsedAtMs: 3 }),
        item({ id: ID2, label: 'tea', lastUsedAtMs: 2 }),
        item({ id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5e', label: null, lastUsedAtMs: 1 }),
        item({ id: '2a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5e', label: null, lastUsedAtMs: 0 }),
      ]),
    );
    expect(list?.map((i) => i.label)).toEqual(['Tea', null]);
  });

  it.each(['__proto__', 'constructor'])('rejects an own "%s" property on an item', (name) => {
    const raw = JSON.parse(
      `{"version":1,"items":[{"id":"${ID1}","label":"tea","durationSeconds":240,"lastUsedAtMs":1,"${name}":{}}]}`,
    ) as unknown;
    expect(recentsKey.decode(raw)).toBeNull();
  });
});

describe('activeKey', () => {
  const running: TimerState = { status: 'running', timer, endsAtMs: 5000, segmentMs: 240_000 };
  const paused: TimerState = { status: 'paused', timer, remainingMs: 1000, segmentMs: 240_000 };
  const ringing: TimerState = {
    status: 'ringing',
    timer: { label: null, durationSeconds: 5 },
    endedAtMs: 7,
  };

  it('has the contract shape and an idle fallback', () => {
    expect(activeKey.key).toBe('chronograph.active');
    expect(activeKey.currentVersion).toBe(1);
    expect(activeKey.migrations).toEqual({});
    expect(activeKey.fallback).toEqual({ status: 'idle' });
  });

  it.each([running, paused, ringing])(
    'round-trips a $status state through encode and decode',
    (state) => {
      const encoded = activeKey.encode(state);
      expect(JSON.parse(JSON.stringify(encoded))).toMatchObject({ version: 1 });
      expect(activeKey.decode(encoded)).toEqual(state);
    },
  );

  it('has no persisted form for idle: encoding throws so write drops it', () => {
    expect(() => activeKey.encode({ status: 'idle' })).toThrow('idle');
  });

  it('decodes the schema example shapes into a new object', () => {
    const raw = activePayload({ status: 'running', endsAtMs: 5000, segmentMs: 240_000 });
    const decoded = activeKey.decode(raw);
    expect(decoded).toEqual(running);
    expect(decoded).not.toBe(raw);
  });

  it('accepts remainingMs equal to segmentMs and rejects more', () => {
    expect(
      activeKey.decode(
        activePayload({ status: 'paused', remainingMs: 240_000, segmentMs: 240_000 }),
      ),
    ).not.toBeNull();
    expect(
      activeKey.decode(
        activePayload({ status: 'paused', remainingMs: 240_001, segmentMs: 240_000 }),
      ),
    ).toBeNull();
  });

  it.each<[string, unknown]>([
    ['null', null],
    ['an array', []],
    ['version 2', { ...activePayload({ status: 'ringing', endedAtMs: 1 }), version: 2 }],
    [
      'an extra top-level property',
      { ...activePayload({ status: 'ringing', endedAtMs: 1 }), x: 1 },
    ],
    ['a missing state', { version: 1, timer }],
    ['a null timer', activePayload({ status: 'ringing', endedAtMs: 1 }, null)],
    [
      'a timer with an extra property',
      activePayload({ status: 'ringing', endedAtMs: 1 }, { ...timer, x: 1 }),
    ],
    [
      'a timer with duration 0',
      activePayload({ status: 'ringing', endedAtMs: 1 }, { ...timer, durationSeconds: 0 }),
    ],
    [
      'a timer with a bad label',
      activePayload({ status: 'ringing', endedAtMs: 1 }, { ...timer, label: 'a\u202Eb' }),
    ],
    ['a null state', activePayload(null)],
    ['an array state', activePayload([])],
    ['a string state', activePayload('running')],
    ['an unknown status', activePayload({ status: 'idle' })],
    ['a running state without segmentMs', activePayload({ status: 'running', endsAtMs: 1 })],
    [
      'a running state with extra property',
      activePayload({ status: 'running', endsAtMs: 1, segmentMs: 1000, x: 1 }),
    ],
    ['segmentMs 999', activePayload({ status: 'running', endsAtMs: 1, segmentMs: 999 })],
    [
      'segmentMs over a day',
      activePayload({ status: 'running', endsAtMs: 1, segmentMs: 86_400_001 }),
    ],
    ['a negative endsAtMs', activePayload({ status: 'running', endsAtMs: -1, segmentMs: 1000 })],
    [
      'a paused state with a negative remainingMs',
      activePayload({ status: 'paused', remainingMs: -1, segmentMs: 1000 }),
    ],
    [
      'a paused state with a bad segment',
      activePayload({ status: 'paused', remainingMs: 0, segmentMs: 5 }),
    ],
    ['a paused state missing remainingMs', activePayload({ status: 'paused', segmentMs: 1000 })],
    ['a ringing state with a bad time', activePayload({ status: 'ringing', endedAtMs: 1.5 })],
    [
      'a ringing state with an extra property',
      activePayload({ status: 'ringing', endedAtMs: 1, remainingMs: 1 }),
    ],
  ])('rejects %s', (_name, payload) => {
    expect(activeKey.decode(payload)).toBeNull();
  });

  it('rejects an own constructor or __proto__ property in the timer or state', () => {
    const inTimer = JSON.parse(
      '{"version":1,"timer":{"label":"tea","durationSeconds":240,"constructor":{}},"state":{"status":"ringing","endedAtMs":1}}',
    ) as unknown;
    const inState = JSON.parse(
      '{"version":1,"timer":{"label":"tea","durationSeconds":240},"state":{"status":"ringing","endedAtMs":1,"__proto__":{}}}',
    ) as unknown;
    expect(activeKey.decode(inTimer)).toBeNull();
    expect(activeKey.decode(inState)).toBeNull();
  });
});

describe('displayKey', () => {
  const rot = { intervalMinutes: 15, anchorAtMs: 1000, startBackgroundId: 'mavora-lake' };
  const payload = (over: Record<string, unknown> = {}) => ({
    version: 1,
    progressDirection: 'fill',
    rotation: null,
    ...over,
  });

  it('has the contract shape and falls back to fill with no rotation', () => {
    expect(displayKey.key).toBe('chronograph.display');
    expect(displayKey.currentVersion).toBe(1);
    expect(displayKey.migrations).toEqual({});
    expect(displayKey.fallback).toEqual({ progressDirection: 'fill', rotation: null });
  });

  it('decodes into new objects and round-trips through encode', () => {
    const input = payload({ progressDirection: 'drain', rotation: rot });
    const decoded = displayKey.decode(input);
    expect(decoded).toEqual({ progressDirection: 'drain', rotation: rot });
    expect(decoded?.rotation).not.toBe(input.rotation);
    expect(displayKey.encode(decoded as never)).toEqual(input);
    expect(displayKey.encode({ progressDirection: 'fill', rotation: null })).toEqual(payload());
    expect(displayKey.decode(payload())).toEqual({ progressDirection: 'fill', rotation: null });
  });

  it.each<[string, unknown]>([
    ['null', null],
    ['an array', []],
    ['version 2', payload({ version: 2 })],
    ['direction up', payload({ progressDirection: 'up' })],
    ['a numeric direction', payload({ progressDirection: 1 })],
    ['a missing rotation', { version: 1, progressDirection: 'fill' }],
    ['an extra property', payload({ x: 1 })],
    ['a string rotation', payload({ rotation: 'on' })],
    ['interval 10', payload({ rotation: { ...rot, intervalMinutes: 10 } })],
    ['a string interval', payload({ rotation: { ...rot, intervalMinutes: '15' } })],
    ['a negative anchor', payload({ rotation: { ...rot, anchorAtMs: -1 } })],
    ['a fractional anchor', payload({ rotation: { ...rot, anchorAtMs: 1.5 } })],
    ['an anchor past the maximum', payload({ rotation: { ...rot, anchorAtMs: 2 ** 53 * 2000 } })],
    ['an uppercase start id', payload({ rotation: { ...rot, startBackgroundId: 'Lake' } })],
    ['a non-string start id', payload({ rotation: { ...rot, startBackgroundId: 5 } })],
    ['an extra rotation property', payload({ rotation: { ...rot, x: 1 } })],
    ['a missing rotation property', payload({ rotation: { intervalMinutes: 5, anchorAtMs: 0 } })],
  ])('rejects %s', (_name, bad) => {
    expect(displayKey.decode(bad)).toBeNull();
  });

  it('accepts the anchor bounds and every interval', () => {
    for (const intervalMinutes of [5, 15, 60]) {
      for (const anchorAtMs of [0, 8_640_000_000_000_000]) {
        expect(
          displayKey.decode(payload({ rotation: { ...rot, intervalMinutes, anchorAtMs } })),
        ).not.toBeNull();
      }
    }
  });

  it.each(['__proto__', 'constructor'])('rejects an own "%s" property', (name) => {
    const bad = JSON.parse(
      `{"version":1,"progressDirection":"fill","rotation":null,"${name}":{"polluted":true}}`,
    ) as unknown;
    expect(displayKey.decode(bad)).toBeNull();
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });
});

describe('pinsKey (1.13.0)', () => {
  const pin = (over: Record<string, unknown> = {}) => ({
    id: ID1,
    label: 'tea',
    durationSeconds: 240,
    ...over,
  });
  const payload = (items: unknown[]) => ({ version: 1, items });

  it('has the contract shape and an empty fallback', () => {
    expect(pinsKey.key).toBe('chronograph.pins');
    expect(pinsKey.currentVersion).toBe(1);
    expect(pinsKey.migrations).toEqual({});
    expect(pinsKey.fallback).toEqual([]);
  });

  it('round-trips new objects, keeping the stored order', () => {
    const raw = payload([pin({ id: ID2, label: null }), pin()]);
    const list = pinsKey.decode(raw) ?? [];
    expect(list.map((i) => i.id)).toEqual([ID2, ID1]);
    expect(list[0]).not.toBe(raw.items[0]);
    expect(pinsKey.encode(list)).toEqual(raw);
    expect(pinsKey.decode(pinsKey.encode([]))).toEqual([]);
  });

  it('accepts 10 items and rejects 11', () => {
    const items = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        pin({ id: `0b6a7c8d-1e2f-4a3b-8c9d-0e1f2a3b4c${String(10 + i)}`, durationSeconds: 60 + i }),
      );
    expect(pinsKey.decode(payload(items(10)))).toHaveLength(10);
    expect(pinsKey.decode(payload(items(11)))).toBeNull();
  });

  it.each([
    ['a non-object', 'x'],
    ['version 2', { version: 2, items: [] }],
    ['an extra property', { version: 1, items: [], x: 1 }],
    ['items not an array', { version: 1, items: {} }],
    ['a non-object item', payload(['x'])],
    ['lastUsedAtMs on an item', payload([pin({ lastUsedAtMs: 1 })])],
    ['a bad uuid', payload([pin({ id: 'nope' })])],
    ['a numeric id', payload([pin({ id: 5 })])],
    ['an empty label', payload([pin({ label: '' })])],
    ['a bidi label', payload([pin({ label: 'te\u202Ea' })])],
    ['duration 0', payload([pin({ durationSeconds: 0 })])],
    ['duration 86401', payload([pin({ durationSeconds: 86_401 })])],
  ])('rejects %s', (_name, raw) => {
    expect(pinsKey.decode(raw)).toBeNull();
  });

  it('drops a later duplicate id or merge key, keeping the first, with no order rule', () => {
    const list = pinsKey.decode(
      payload([
        pin({ label: 'Tea' }),
        pin({ label: 'eggs' }),
        pin({ id: ID2, label: 'tea' }),
        pin({ id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5e', label: null }),
      ]),
    );
    expect(list?.map((i) => i.label)).toEqual(['Tea', null]);
  });

  it.each(['__proto__', 'constructor'])('rejects an own "%s" property on an item', (name) => {
    const raw = JSON.parse(
      `{"version":1,"items":[{"id":"${ID1}","label":"tea","durationSeconds":240,"${name}":{}}]}`,
    ) as unknown;
    expect(pinsKey.decode(raw)).toBeNull();
  });
});

describe('presetsKey (1.13.0)', () => {
  const item = (over: Record<string, unknown> = {}) => ({
    id: ID1,
    label: 'tea',
    durationSeconds: 240,
    ...over,
  });
  const many = (n: number) =>
    Array.from({ length: n }, (_, i) =>
      item({ id: `0b6a7c8d-1e2f-4a3b-8c9d-0e1f2a3b4c${String(10 + i)}`, durationSeconds: 60 + i }),
    );

  it('has the contract shape and falls back to the built-ins', () => {
    expect(presetsKey.key).toBe('chronograph.presets');
    expect(presetsKey.currentVersion).toBe(1);
    expect(presetsKey.migrations).toEqual({});
    expect(presetsKey.fallback).toBe(DEFAULT_PRESETS);
  });

  it('round-trips, allows empty, accepts 8 and rejects 9', () => {
    const raw = { version: 1, items: [item({ id: ID2, label: null }), item()] };
    const list = presetsKey.decode(raw) ?? [];
    expect(presetsKey.encode(list)).toEqual(raw);
    expect(presetsKey.decode({ version: 1, items: [] })).toEqual([]);
    expect(presetsKey.decode({ version: 1, items: many(8) })).toHaveLength(8);
    expect(presetsKey.decode({ version: 1, items: many(9) })).toBeNull();
  });

  it('rejects a bad item and drops a duplicate merge key', () => {
    expect(presetsKey.decode({ version: 1, items: [item({ id: 'nope' })] })).toBeNull();
    const list = presetsKey.decode({
      version: 1,
      items: [item({ label: 'Tea' }), item({ id: ID2, label: 'tea' })],
    });
    expect(list?.map((i) => i.label)).toEqual(['Tea']);
  });

  it('the built-ins are 1, 3, 5, 10 and 25 min with valid ids', () => {
    expect(DEFAULT_PRESETS.map((p) => p.durationSeconds)).toEqual([60, 180, 300, 600, 1500]);
    expect(presetsKey.decode(presetsKey.encode(DEFAULT_PRESETS))).toEqual(DEFAULT_PRESETS);
  });
});

describe('timersKey (2.0.0)', () => {
  const ID3 = '10000003-1e2f-4a3b-8c9d-0e1f2a3b4c5d';
  const ID4 = '10000004-1e2f-4a3b-8c9d-0e1f2a3b4c5d';
  const ID5 = '10000005-1e2f-4a3b-8c9d-0e1f2a3b4c5d';
  const runningItem = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    timer,
    state: { status: 'running', endsAtMs: 5000, segmentMs: 240_000 },
    ...over,
  });
  const pausedItem = (id: string) => ({
    id,
    timer: { label: null, durationSeconds: 900 },
    state: { status: 'paused', remainingMs: 600_000, segmentMs: 900_000 },
  });
  const ringingItem = (id: string) => ({
    id,
    timer,
    state: { status: 'ringing', endedAtMs: 7 },
  });
  const payload = (...items: unknown[]) => ({ version: 1, items });

  it('has the contract shape and a frozen empty fallback', () => {
    expect(timersKey.key).toBe('chronograph.timers');
    expect(timersKey.currentVersion).toBe(1);
    expect(timersKey.migrations).toEqual({});
    expect(timersKey.fallback).toEqual([]);
    expect(Object.isFrozen(timersKey.fallback)).toBe(true);
  });

  it('round-trips running, paused and ringing items in order', () => {
    const raw = payload(runningItem(ID1), pausedItem(ID2), ringingItem(ID3));
    const set = timersKey.decode(raw) ?? [];
    expect(set.map((t) => t.state.status)).toEqual(['running', 'paused', 'ringing']);
    expect(set[0]?.state.timer).toEqual(timer);
    expect(timersKey.encode(set)).toEqual(raw);
  });

  it('accepts 4 items and rejects 5 and none', () => {
    expect(
      timersKey.decode(
        payload(runningItem(ID1), runningItem(ID2), runningItem(ID3), runningItem(ID4)),
      ),
    ).toHaveLength(4);
    expect(
      timersKey.decode(
        payload(
          runningItem(ID1),
          runningItem(ID2),
          runningItem(ID3),
          runningItem(ID4),
          runningItem(ID5),
        ),
      ),
    ).toBeNull();
    expect(timersKey.decode(payload())).toBeNull();
    expect(timersKey.decode({ version: 1, items: 'x' })).toBeNull();
  });

  it('rejects the whole key for one bad item, an extra key, a wrong version or a non-record', () => {
    const good = runningItem(ID1);
    expect(timersKey.decode(payload(good, runningItem('nope')))).toBeNull();
    expect(timersKey.decode(payload(good, runningItem(ID2, { id: 7 })))).toBeNull();
    expect(timersKey.decode(payload(good, runningItem(ID2, { pinned: true })))).toBeNull();
    expect(timersKey.decode(payload(good, { id: ID2, timer }))).toBeNull();
    expect(
      timersKey.decode(
        payload(good, runningItem(ID2, { timer: { label: 'tea', durationSeconds: 0 } })),
      ),
    ).toBeNull();
    expect(
      timersKey.decode(payload(good, runningItem(ID2, { state: { status: 'idle' } }))),
    ).toBeNull();
    expect(
      timersKey.decode(
        payload(good, runningItem(ID2, { timer: { label: 'te\u202ea', durationSeconds: 5 } })),
      ),
    ).toBeNull();
    expect(timersKey.decode(payload(good, 'x'))).toBeNull();
    expect(timersKey.decode({ ...payload(good), extra: 1 })).toBeNull();
    expect(timersKey.decode({ version: 2, items: [good] })).toBeNull();
    expect(timersKey.decode(null)).toBeNull();
  });

  it('applies the activeKey state rules to each item (positive control: the same item with remaining <= segment passes)', () => {
    const paused = (remainingMs: number) => ({
      id: ID2,
      timer,
      state: { status: 'paused', remainingMs, segmentMs: 240_000 },
    });
    expect(timersKey.decode(payload(paused(240_000)))).toHaveLength(1);
    expect(timersKey.decode(payload(paused(240_001)))).toBeNull();
  });

  it('lower-cases ids and drops a repeated id, keeping the first item', () => {
    const set = timersKey.decode(
      payload(
        runningItem(ID1.toUpperCase()),
        runningItem(ID1, { timer: { label: 'eggs', durationSeconds: 300 } }),
        runningItem(ID2),
      ),
    );
    expect(set?.map((t) => t.id)).toEqual([ID1, ID2]);
    expect(set?.[0]?.state.timer.label).toBe('tea');
  });

  it('allows two timers with the same label and duration', () => {
    expect(timersKey.decode(payload(runningItem(ID1), runningItem(ID2)))).toHaveLength(2);
  });

  it('encode throws for an empty set and copies only known fields', () => {
    expect(() => timersKey.encode([])).toThrow();
    const dirty = {
      id: ID1,
      extra: 1,
      state: {
        status: 'running',
        timer: { label: 'tea', durationSeconds: 240, extra: 1 },
        endsAtMs: 5000,
        segmentMs: 240_000,
        extra: 1,
      },
    };
    expect(timersKey.encode([dirty as never])).toEqual(payload(runningItem(ID1)));
  });
});
