/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { type Obj, walkSchema } from './schemaChecker';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (path: string): Obj => JSON.parse(readFileSync(path, 'utf8')) as Obj;
const walk = (schema: Obj, classes: readonly string[] = ['public']): string[] =>
  walkSchema(schema, schema, classes);
const fixture = (name: string): Obj =>
  read(join(import.meta.dirname, 'fixtures', 'schemas', `${name}.json`));

const realSchema = read(join(ROOT, 'contracts', 'assets.schema.json'));
const dataClasses = read(join(ROOT, '.claude', 'team.json')).data_classes as string[];

describe('assets schema whole-schema walk', () => {
  it('accepts the real schema, every subschema reached or not', () => {
    expect(walk(realSchema, dataClasses)).toEqual([]);
  });

  it('accepts a schema using every supported keyword', () => {
    expect(walk(fixture('good-all-keywords'))).toEqual([]);
  });

  it.each([
    ['bad-not-unknown-keyword', '/properties/a/not/format'],
    ['bad-oneof-unknown-keyword', '/oneOf/1/format'],
    ['bad-if-unknown-keyword', '/if/format'],
    ['bad-defs-unreached-unknown-keyword', '/$defs/Orphan/format'],
    ['bad-minlength-string', '/properties/a/minLength'],
    ['bad-type-number', '/properties/a/type'],
    ['bad-required-string', '/required'],
    ['bad-dangling-ref', '/properties/a/$ref'],
    ['bad-proto-key', '/properties/a/__proto__'],
    ['bad-enum-empty', '/enum'],
    ['bad-pattern-invalid', '/pattern'],
    ['bad-minimum-string', '/minimum'],
    ['bad-additional-properties', '/additionalProperties'],
    ['bad-items-array', '/items'],
    ['bad-allof-empty', '/allOf'],
    ['bad-properties-not-schemas', '/properties'],
    ['bad-data-class', '/x-data-class'],
    ['bad-contract-version', '/x-contract-version'],
    ['bad-required-duplicate', '/required'],
    ['bad-type-empty-list', '/type'],
    ['bad-ref-not-defs', '/$ref'],
  ])('%s fails with the pointer %s', (name, pointer) => {
    const errors = walk(fixture(name));
    expect(errors.some((e) => e.startsWith(`${pointer}:`))).toBe(true);
  });

  it('does not treat an inherited property as present', () => {
    expect(walk(Object.create({ type: 'number' }) as Obj)).toEqual([]);
  });
});
