/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PRESETS } from '../../src/domain/presets';
import { legacyTimerId } from '../../src/domain/timerSet';
import type { PersistedKey } from '../../src/storage/appStorage';
import {
  activeKey,
  displayKey,
  pinsKey,
  presetsKey,
  recentsKey,
  settingsKey,
  timersKey,
} from '../../src/storage/keys';

/**
 * Contract conformance (design section 5): every fixture is validated by Ajv 2020 against contracts/storage.schema.json
 * AND by the runtime guards in src/storage/keys.ts, and the two must agree. `invalid-guard-only/` holds payloads the
 * schema accepts but the guards reject (or, for duplicates, dedupe). Dev-only: Ajv never ships.
 */

const REPO = resolve(import.meta.dirname, '../..');
const FIXTURES = resolve(import.meta.dirname, 'fixtures/storage');
const schema = JSON.parse(readFileSync(join(REPO, 'contracts/storage.schema.json'), 'utf8')) as {
  $id: string;
  $defs: Record<string, { examples?: unknown[] }>;
};

const ajv = new Ajv2020({
  strict: true,
  allErrors: true,
  formats: { uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i },
});
ajv.addKeyword({ keyword: 'x-data-class' });
ajv.addKeyword({ keyword: 'x-contract-version' });
ajv.addSchema(schema);

const KEYS = {
  settings: { key: settingsKey, name: 'chronograph.settings', def: 'SettingsV1' },
  display: { key: displayKey, name: 'chronograph.display', def: 'DisplayV1' },
  recents: { key: recentsKey, name: 'chronograph.recents', def: 'RecentsV1' },
  pins: { key: pinsKey, name: 'chronograph.pins', def: 'PinsV1' },
  presets: { key: presetsKey, name: 'chronograph.presets', def: 'PresetsV1' },
  active: { key: activeKey, name: 'chronograph.active', def: 'ActiveTimerV1' },
  timers: { key: timersKey, name: 'chronograph.timers', def: 'TimersV1' },
} as const;
type KeyId = keyof typeof KEYS;

function schemaAccepts(id: KeyId, payload: unknown): boolean {
  const validate = ajv.getSchema(`${schema.$id}#/$defs/${KEYS[id].def}`);
  if (validate === undefined) throw new Error(`no schema for ${id}`);
  return validate(payload) === true;
}

function guard(id: KeyId, payload: unknown): unknown {
  return (KEYS[id].key as PersistedKey<unknown>).decode(payload);
}

interface Fixture {
  readonly file: string;
  readonly id: KeyId;
  readonly payload: unknown;
}

function load(dir: string): Fixture[] {
  return readdirSync(join(FIXTURES, dir))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((file) => ({
      file,
      id: file.split('.')[0] as KeyId,
      payload: JSON.parse(readFileSync(join(FIXTURES, dir, file), 'utf8')) as unknown,
    }));
}

const valid = load('valid');
const invalid = load('invalid');
const guardOnly = load('invalid-guard-only');

/** Guard-only fixtures that are not rejected: the guard dedupes them, keeping the newest. Expected item ids, in order. */
const DEDUPED: Readonly<Record<string, readonly string[]>> = {
  'recents.duplicate-id.json': ['6f1c2d4e-8a9b-4c3d-9e2f-1a2b3c4d5e6f'],
  'recents.duplicate-merge-key.json': [
    '6f1c2d4e-8a9b-4c3d-9e2f-1a2b3c4d5e6f',
    '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5e',
  ],
  'pins.duplicate-id.json': ['10000001-1e2f-4a3b-8c9d-0e1f2a3b4c5d'],
  'pins.duplicate-merge-key.json': [
    '10000001-1e2f-4a3b-8c9d-0e1f2a3b4c5d',
    '10000003-1e2f-4a3b-8c9d-0e1f2a3b4c5d',
  ],
  'timers.duplicate-id.json': ['6f1c2d4e-8a9b-4c3d-9e2f-1a2b3c4d5e6f'],
  'timers.duplicate-id-mixed-case.json': ['6f1c2d4e-8a9b-4c3d-9e2f-1a2b3c4d5e6f'],
  'presets.duplicate-merge-key.json': [
    '10000001-1e2f-4a3b-8c9d-0e1f2a3b4c5d',
    '10000003-1e2f-4a3b-8c9d-0e1f2a3b4c5d',
  ],
};

describe('storage contract: fixtures', () => {
  it('has fixtures for every key in every folder', () => {
    for (const id of Object.keys(KEYS)) {
      expect(valid.some((f) => f.id === id)).toBe(true);
      expect(invalid.some((f) => f.id === id)).toBe(true);
    }
    // settings and display have no rule beyond their schema, so only recents and active have guard-only fixtures
    for (const id of ['recents', 'pins', 'presets', 'active', 'timers'])
      expect(guardOnly.some((f) => f.id === id)).toBe(true);
    expect(invalid.map((f) => f.file)).toEqual(
      expect.arrayContaining([
        'settings.proto-key.json',
        'settings.constructor-key.json',
        'display.proto-key.json',
        'display.constructor-key.json',
        'recents.proto-in-item.json',
        'pins.proto-key.json',
        'pins.constructor-key.json',
        'presets.proto-key.json',
        'active.constructor-in-timer.json',
        'active.proto-state.json',
        'timers.proto-key.json',
        'timers.constructor-in-item.json',
      ]),
    );
  });

  it('decodes display fixtures to new objects (and a new rotation) that survive encode then decode', () => {
    const displays = valid.filter((f) => f.id === 'display');
    expect(displays.length).toBe(5);
    for (const { payload } of displays) {
      const decoded = displayKey.decode(payload);
      expect(decoded).not.toBeNull();
      const again = displayKey.decode(displayKey.encode(decoded as never));
      expect(again).toEqual(decoded);
      const input = payload as { rotation: object | null };
      if (input.rotation !== null) {
        expect(decoded?.rotation).not.toBe(input.rotation);
        expect(again?.rotation).not.toBe(decoded?.rotation);
      }
    }
  });

  it('presets.empty.json decodes to [] while an absent key reads the built-ins', () => {
    const empty = valid.find((f) => f.file === 'presets.empty.json')?.payload;
    expect(presetsKey.decode(empty)).toEqual([]);
    expect(presetsKey.fallback).toBe(DEFAULT_PRESETS);
    expect(DEFAULT_PRESETS).toHaveLength(5);
  });

  it('decodes presets fixtures to new items that survive encode then decode', () => {
    for (const { payload } of valid.filter((f) => f.id === 'presets')) {
      const decoded = presetsKey.decode(payload) ?? [];
      expect(decoded.length).toBe((payload as { items: object[] }).items.length);
      expect(presetsKey.decode(presetsKey.encode(decoded))).toEqual(decoded);
    }
  });

  it('decodes pins fixtures to new items that survive encode then decode', () => {
    for (const { payload } of valid.filter((f) => f.id === 'pins')) {
      const decoded = pinsKey.decode(payload) ?? [];
      const items = (payload as { items: object[] }).items;
      expect(decoded.length).toBe(items.length);
      decoded.forEach((d, i) => {
        expect(d).not.toBe(items[i]);
      });
      expect(pinsKey.decode(pinsKey.encode(decoded))).toEqual(decoded);
    }
  });

  it('decodes timers fixtures to new items with lower-case ids that survive encode then decode', () => {
    const files = valid.filter((f) => f.id === 'timers');
    expect(files.length).toBe(5);
    for (const { payload } of files) {
      const decoded = timersKey.decode(payload) ?? [];
      const items = (payload as { items: { id: string }[] }).items;
      expect(decoded.length).toBe(items.length);
      decoded.forEach((d, i) => {
        expect(d).not.toBe(items[i]);
        expect(d.id).toBe(d.id.toLowerCase());
      });
      expect(timersKey.decode(timersKey.encode(decoded))).toEqual(decoded);
    }
  });

  it('timers.legacy-id.json carries the id legacyTimerId makes for its state', () => {
    const payload = valid.find((f) => f.file === 'timers.legacy-id.json')?.payload;
    const [only] = timersKey.decode(payload) ?? [];
    expect(only).toBeDefined();
    expect(only?.id).toBe(legacyTimerId(only!.state));
  });

  it('timers.duplicate-id-mixed-case.json has one id in two cases before the guard lower-cases it', () => {
    const payload = guardOnly.find(
      (f) => f.file === 'timers.duplicate-id-mixed-case.json',
    )?.payload;
    const ids = (payload as { items: { id: string }[] }).items.map((i) => i.id);
    expect(ids[0]).not.toBe(ids[1]);
    expect(ids[0]?.toLowerCase()).toBe(ids[1]);
  });

  it('keeps the prototype keys as own properties after JSON.parse', () => {
    const proto = invalid.find((f) => f.file === 'settings.proto-key.json')?.payload;
    expect(Object.hasOwn(proto as object, '__proto__')).toBe(true);
  });

  describe.each(valid)('valid/$file', ({ id, payload }) => {
    it('passes the schema and the guard, and round-trips through encode', () => {
      expect(schemaAccepts(id, payload)).toBe(true);
      const decoded = guard(id, payload);
      expect(decoded).not.toBeNull();
      expect(decoded).not.toBe(payload);
      expect(
        JSON.parse(JSON.stringify((KEYS[id].key as PersistedKey<unknown>).encode(decoded))),
      ).toEqual(payload);
    });
  });

  describe.each(invalid)('invalid/$file', ({ id, payload }) => {
    it('fails the schema and the guard', () => {
      expect(schemaAccepts(id, payload)).toBe(false);
      expect(guard(id, payload)).toBeNull();
    });
  });

  describe.each(guardOnly)('invalid-guard-only/$file', ({ file, id, payload }) => {
    it('passes the schema; the guard rejects it or dedupes it', () => {
      expect(schemaAccepts(id, payload)).toBe(true);
      const decoded = guard(id, payload);
      const expectedIds = DEDUPED[file];
      if (expectedIds === undefined) {
        expect(decoded).toBeNull();
      } else {
        expect((decoded as { id: string }[]).map((i) => i.id)).toEqual(expectedIds);
      }
    });
  });

  it('lists every deduped fixture', () => {
    const files = new Set(guardOnly.map((f) => f.file));
    for (const file of Object.keys(DEDUPED)) expect(files.has(file)).toBe(true);
  });

  it('does not pollute Object.prototype', () => {
    for (const f of invalid) guard(f.id, f.payload);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });
});

describe('storage contract: schema examples', () => {
  it.each([
    ['settings', 'SettingsV1'],
    ['display', 'DisplayV1'],
    ['recents', 'RecentsV1'],
    ['pins', 'PinsV1'],
    ['presets', 'PresetsV1'],
    ['active', 'ActiveTimerV1'],
    ['timers', 'TimersV1'],
  ] as const)('every %s example validates and passes the guard', (id, def) => {
    const examples = schema.$defs[def]?.examples ?? [];
    expect(examples.length).toBeGreaterThan(0);
    for (const example of examples) {
      expect(schemaAccepts(id, example)).toBe(true);
      expect(guard(id, example)).not.toBeNull();
    }
  });

  it('the fallbacks are valid payloads once encoded (except idle, which removes the key)', () => {
    expect(schemaAccepts('settings', settingsKey.encode(settingsKey.fallback))).toBe(true);
    expect(schemaAccepts('display', displayKey.encode(displayKey.fallback))).toBe(true);
    expect(schemaAccepts('recents', recentsKey.encode(recentsKey.fallback))).toBe(true);
    expect(schemaAccepts('pins', pinsKey.encode(pinsKey.fallback))).toBe(true);
    expect(schemaAccepts('presets', presetsKey.encode(presetsKey.fallback))).toBe(true);
  });
});
