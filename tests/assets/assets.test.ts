/// <reference types="node" />
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

/**
 * Asset enforcement (design section 9, rules 1-4 and 6; rule 5 is checked in the audio test).
 * The checks are plain functions over (manifest, root, ASSETS.md text) so they can run against
 * good and bad fixtures as well as the real repository.
 */

const REPO = resolve(import.meta.dirname, '../..');
const FIXTURES = resolve(import.meta.dirname, 'fixtures');

// ---------------------------------------------------------------------------
// Minimal JSON Schema (2020-12) checker: only the keywords assets.schema.json uses.
// ---------------------------------------------------------------------------
type Obj = Record<string, unknown>;
interface Outcome {
  errors: string[];
  evaluated: Set<string>;
}

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Keywords that annotate or organise but never constrain data. */
const ANNOTATION_KEYWORDS = new Set([
  '$schema',
  '$id',
  '$comment',
  '$defs',
  'title',
  'description',
  'examples',
  'default',
]);
/** Keywords this checker enforces. Anything else (not `x-*`) makes the check fail, never pass. */
const IMPLEMENTED_KEYWORDS = new Set([
  '$ref',
  'type',
  'const',
  'enum',
  'pattern',
  'minLength',
  'maxLength',
  'minimum',
  'maximum',
  'minItems',
  'maxItems',
  'items',
  'properties',
  'required',
  'additionalProperties',
  'unevaluatedProperties',
  'allOf',
  'oneOf',
  'not',
  'if',
  'then',
  'else',
]);
const IMPLEMENTED_TYPES = new Set(['string', 'integer', 'object', 'array']);

/** Fail closed: a keyword we don't implement is an error, not a silent pass. */
function unsupportedErrors(schema: Obj, path: string): string[] {
  const errors: string[] = [];
  for (const key of Object.keys(schema)) {
    if (ANNOTATION_KEYWORDS.has(key) || key.startsWith('x-') || IMPLEMENTED_KEYWORDS.has(key)) {
      continue;
    }
    errors.push(`${path}: unsupported schema keyword ${key}`);
  }
  if (typeof schema.type === 'string' && !IMPLEMENTED_TYPES.has(schema.type)) {
    errors.push(`${path}: unsupported schema type ${schema.type}`);
  }
  if (Array.isArray(schema.type)) errors.push(`${path}: unsupported schema type list`);
  if ('additionalProperties' in schema && schema.additionalProperties !== false) {
    errors.push(`${path}: unsupported additionalProperties value`);
  }
  if ('unevaluatedProperties' in schema && schema.unevaluatedProperties !== false) {
    errors.push(`${path}: unsupported unevaluatedProperties value`);
  }
  return errors;
}

function resolveRef(root: Obj, ref: string): Obj {
  let node: unknown = root;
  for (const key of ref.slice(2).split('/')) {
    if (!isObj(node) || !Object.hasOwn(node, key)) throw new Error(`Unresolvable $ref ${ref}`);
    node = node[key];
  }
  return node as Obj;
}

function check(schema: Obj, data: unknown, root: Obj, path: string): Outcome {
  const errors: string[] = [];
  const evaluated = new Set<string>();
  const absorb = (o: Outcome): void => {
    errors.push(...o.errors);
    o.evaluated.forEach((k) => evaluated.add(k));
  };

  errors.push(...unsupportedErrors(schema, path));
  if (typeof schema.$ref === 'string')
    absorb(check(resolveRef(root, schema.$ref), data, root, path));
  if (Object.hasOwn(schema, 'const') && JSON.stringify(schema.const) !== JSON.stringify(data)) {
    errors.push(`${path}: must equal ${JSON.stringify(schema.const)}`);
  }
  if (Array.isArray(schema.enum) && !schema.enum.includes(data)) {
    errors.push(`${path}: must be one of ${JSON.stringify(schema.enum)}`);
  }
  if (schema.type === 'string' && typeof data !== 'string')
    errors.push(`${path}: must be a string`);
  if (schema.type === 'integer' && !Number.isInteger(data))
    errors.push(`${path}: must be an integer`);
  if (schema.type === 'object' && !isObj(data)) errors.push(`${path}: must be an object`);
  if (schema.type === 'array' && !Array.isArray(data)) errors.push(`${path}: must be an array`);

  if (typeof data === 'string') {
    if (typeof schema.pattern === 'string' && !new RegExp(schema.pattern).test(data)) {
      errors.push(`${path}: does not match pattern ${schema.pattern}`);
    }
    if (typeof schema.minLength === 'number' && data.length < schema.minLength) {
      errors.push(`${path}: shorter than ${schema.minLength}`);
    }
    if (typeof schema.maxLength === 'number' && data.length > schema.maxLength) {
      errors.push(`${path}: longer than ${schema.maxLength}`);
    }
  }
  if (typeof data === 'number') {
    if (typeof schema.minimum === 'number' && data < schema.minimum) {
      errors.push(`${path}: below minimum ${schema.minimum}`);
    }
    if (typeof schema.maximum === 'number' && data > schema.maximum) {
      errors.push(`${path}: above maximum ${schema.maximum}`);
    }
  }
  if (Array.isArray(data)) {
    if (typeof schema.minItems === 'number' && data.length < schema.minItems) {
      errors.push(`${path}: fewer than ${schema.minItems} items (minItems)`);
    }
    if (typeof schema.maxItems === 'number' && data.length > schema.maxItems) {
      errors.push(`${path}: more than ${schema.maxItems} items (maxItems)`);
    }
    if (isObj(schema.items)) {
      const items = schema.items;
      data.forEach((item, i) => absorb(check(items, item, root, `${path}[${i}]`)));
    }
  }
  if (isObj(data)) {
    const props = isObj(schema.properties) ? schema.properties : {};
    if (Array.isArray(schema.required)) {
      for (const key of schema.required as string[]) {
        if (!Object.hasOwn(data, key)) errors.push(`${path}: missing required property ${key}`);
      }
    }
    for (const [key, sub] of Object.entries(props)) {
      if (Object.hasOwn(data, key)) {
        evaluated.add(key);
        errors.push(...check(sub as Obj, data[key], root, `${path}.${key}`).errors);
      }
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(data)) {
        if (!Object.hasOwn(props, key)) errors.push(`${path}: unexpected property ${key}`);
      }
    }
  }

  if (Array.isArray(schema.allOf)) {
    for (const sub of schema.allOf as Obj[]) absorb(check(sub, data, root, path));
  }
  if (Array.isArray(schema.oneOf)) {
    const results = (schema.oneOf as Obj[]).map((sub) => check(sub, data, root, path));
    const passing = results.filter((r) => r.errors.length === 0);
    if (passing.length === 1) {
      absorb(passing[0] as Outcome);
    } else {
      const detail = results.map((r) => r.errors.join('; ')).join(' | ');
      errors.push(
        `${path}: matches ${passing.length} of ${results.length} oneOf branches (${detail})`,
      );
    }
  }
  if (isObj(schema.not) && check(schema.not, data, root, path).errors.length === 0) {
    errors.push(`${path}: matches a forbidden schema`);
  }
  if (isObj(schema.if)) {
    const cond = check(schema.if, data, root, path);
    if (cond.errors.length === 0) {
      cond.evaluated.forEach((k) => evaluated.add(k));
      if (isObj(schema.then)) absorb(check(schema.then, data, root, path));
    } else if (isObj(schema.else)) {
      absorb(check(schema.else, data, root, path));
    }
  }
  if (schema.unevaluatedProperties === false && isObj(data)) {
    for (const key of Object.keys(data)) {
      if (!evaluated.has(key)) errors.push(`${path}: unevaluated property ${key}`);
    }
  }
  return { errors, evaluated };
}

const schema = JSON.parse(readFileSync(join(REPO, 'contracts/assets.schema.json'), 'utf8')) as Obj;

/** Rule 1. `relaxCounts` drops the array minItems (the real manifest is filled in over F6b-F6d). */
function schemaErrors(manifest: unknown, relaxCounts: boolean, schemaDoc: Obj = schema): string[] {
  const root = structuredClone(schemaDoc);
  if (relaxCounts) {
    for (const sub of Object.values(root.properties as Record<string, Obj>)) delete sub.minItems;
  }
  return check(root, manifest, root, '$').errors;
}

// ---------------------------------------------------------------------------
// Rules 2-4 and 6.
// ---------------------------------------------------------------------------
interface Entry {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly licence: string;
  readonly sourceUrl?: string;
  readonly kind?: string;
  readonly family?: string;
  readonly file?: string;
  readonly sha256?: string;
  readonly bytes?: number;
  readonly thumbFile?: string;
  readonly thumbSha256?: string;
  readonly thumbBytes?: number;
}
interface Doc {
  readonly defaults: { readonly soundId: string; readonly backgroundId: string };
  readonly sounds: Entry[];
  readonly backgrounds: Entry[];
  readonly fonts: Entry[];
  readonly icons: Entry[];
}

interface FileRef {
  readonly file: string;
  readonly sha256: string;
  readonly bytes: number;
}

function fileRefs(doc: Doc): FileRef[] {
  const refs: FileRef[] = [];
  for (const e of [...doc.sounds, ...doc.backgrounds, ...doc.icons]) {
    if (e.file !== undefined)
      refs.push({ file: e.file, sha256: e.sha256 ?? '', bytes: e.bytes ?? 0 });
    if (e.thumbFile !== undefined) {
      refs.push({ file: e.thumbFile, sha256: e.thumbSha256 ?? '', bytes: e.thumbBytes ?? 0 });
    }
  }
  return refs;
}

function listFiles(root: string, dir: string): string[] {
  const abs = join(root, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? listFiles(root, `${dir}/${d.name}`) : [`${dir}/${d.name}`],
  );
}

/** Rule 2: the files on disk are exactly the files the manifest references. */
function fileSetErrors(doc: Doc, root: string): string[] {
  const referenced = new Set(fileRefs(doc).map((r) => r.file));
  const onDisk = new Set(
    ['src/assets/sounds', 'src/assets/backgrounds', 'public/icons'].flatMap((d) =>
      listFiles(root, d),
    ),
  );
  return [
    ...[...referenced].filter((f) => !onDisk.has(f)).map((f) => `missing file: ${f}`),
    ...[...onDisk].filter((f) => !referenced.has(f)).map((f) => `unreferenced file: ${f}`),
  ];
}

/** Rule 3: sha256 and size of each file match its entry. */
function integrityErrors(doc: Doc, root: string): string[] {
  const errors: string[] = [];
  for (const ref of fileRefs(doc)) {
    const abs = join(root, ref.file);
    if (!existsSync(abs)) continue; // reported by rule 2
    const data = readFileSync(abs);
    if (data.length !== ref.bytes) errors.push(`wrong byte size: ${ref.file}`);
    if (createHash('sha256').update(data).digest('hex') !== ref.sha256) {
      errors.push(`wrong sha256: ${ref.file}`);
    }
  }
  return errors;
}

interface Row {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly source: string;
  readonly licence: string;
}

function parseAssetsMd(text: string): Row[] {
  const rows: Row[] = [];
  for (const line of text.split('\n')) {
    if (!line.trimStart().startsWith('|')) continue;
    const cells = line
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((c) => c.trim());
    const id = (cells[0] ?? '').replaceAll('`', '');
    if (id.toLowerCase() === 'id' || /^:?-+:?$/.test(id)) continue; // header, separator
    rows.push({
      id,
      title: cells[1] ?? '',
      author: cells[2] ?? '',
      source: cells[3] ?? '',
      licence: cells[4] ?? '',
    });
  }
  return rows;
}

/** Rule 4: ASSETS.md has exactly one matching row per manifest entry. */
function assetsMdErrors(doc: Doc, text: string): string[] {
  const errors: string[] = [];
  const rows = parseAssetsMd(text);
  const entries = [...doc.sounds, ...doc.backgrounds, ...doc.fonts, ...doc.icons];
  for (const e of entries) {
    const matches = rows.filter((r) => r.id === e.id);
    const row = matches[0];
    if (row === undefined) {
      errors.push(`ASSETS.md has no row for ${e.id}`);
      continue;
    }
    if (matches.length > 1) errors.push(`ASSETS.md has ${matches.length} rows for ${e.id}`);
    const expected = {
      title: e.family ?? e.title,
      author: e.author,
      source: e.sourceUrl ?? 'original',
      licence: e.licence,
    };
    for (const [field, value] of Object.entries(expected)) {
      if (row[field as keyof Row] !== value) {
        errors.push(
          `ASSETS.md row ${e.id}: ${field} is "${row[field as keyof Row]}", manifest says "${value}"`,
        );
      }
    }
  }
  for (const r of rows) {
    if (!entries.some((e) => e.id === r.id))
      errors.push(`ASSETS.md has a row with no manifest entry: ${r.id}`);
  }
  return errors;
}

/** Rule 6: the default sound is synth; the default background is plain or exists. */
function defaultsErrors(doc: Doc): string[] {
  const errors: string[] = [];
  const sound = doc.sounds.find((s) => s.id === doc.defaults.soundId);
  if (sound === undefined) errors.push(`defaults.soundId "${doc.defaults.soundId}" is not a sound`);
  else if (sound.kind !== 'synth')
    errors.push(`defaults.soundId "${sound.id}" must be a synth sound`);
  const bgId = doc.defaults.backgroundId;
  if (bgId !== 'plain' && !doc.backgrounds.some((b) => b.id === bgId)) {
    errors.push(`defaults.backgroundId "${bgId}" is neither plain nor a background`);
  }
  return errors;
}

/** Rule 7: every id is unique across sounds, backgrounds, fonts and icons. */
function uniqueIdErrors(doc: Doc): string[] {
  const seen = new Set<string>();
  const errors: string[] = [];
  for (const e of [...doc.sounds, ...doc.backgrounds, ...doc.fonts, ...doc.icons]) {
    if (seen.has(e.id)) errors.push(`duplicate id: ${e.id}`);
    seen.add(e.id);
  }
  return errors;
}

function allErrors(
  manifest: unknown,
  root: string,
  assetsMd: string,
  relaxCounts: boolean,
): string[] {
  const structural = schemaErrors(manifest, relaxCounts);
  if (structural.length > 0) return structural; // later rules need a well-formed document
  const doc = manifest as Doc;
  return [
    ...fileSetErrors(doc, root),
    ...integrityErrors(doc, root),
    ...assetsMdErrors(doc, assetsMd),
    ...defaultsErrors(doc),
    ...uniqueIdErrors(doc),
  ];
}

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const readText = (path: string): string => readFileSync(path, 'utf8');

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
const GOOD = join(FIXTURES, 'good');
const goodManifest = readJson(join(GOOD, 'manifest.json'));
const goodMd = readText(join(GOOD, 'ASSETS.md'));
const run = (manifestFile: string, mdFile?: string): string[] =>
  allErrors(
    readJson(join(FIXTURES, 'bad', manifestFile)),
    GOOD,
    mdFile === undefined ? goodMd : readText(join(FIXTURES, 'bad', mdFile)),
    false,
  );

describe('enforcement against fixtures', () => {
  it('accepts the good fixture', () => {
    expect(allErrors(goodManifest, GOOD, goodMd, false)).toEqual([]);
  });

  it.each([
    ['rule 1: licence outside the allow-list', 'manifest-licence-not-open.json', 'licence'],
    ['rule 1: source host not approved', 'manifest-source-host.json', 'sourceUrl'],
    ['rule 1: extra property', 'manifest-extra-property.json', 'volume'],
    ['rule 1: synth sound that is not original', 'manifest-synth-third-party.json', 'origin'],
    ['rule 1: too few sounds', 'manifest-too-few-sounds.json', 'minItems'],
    ['rule 1: photo over the byte budget', 'manifest-bytes-too-big.json', 'bytes'],
    [
      'rule 2: manifest references a missing file',
      'manifest-missing-file.json',
      'missing file: src/assets/sounds/ghost.mp3',
    ],
    [
      'rule 2: file on disk has no entry',
      'manifest-unlisted-file.json',
      'unreferenced file: src/assets/sounds/bong.mp3',
    ],
    [
      'rule 3: wrong sha256',
      'manifest-wrong-hash.json',
      'wrong sha256: src/assets/sounds/glass.mp3',
    ],
    [
      'rule 3: wrong byte size',
      'manifest-wrong-bytes.json',
      'wrong byte size: src/assets/sounds/glass.mp3',
    ],
    [
      'rule 6: default sound is a file sound',
      'manifest-default-sound-file.json',
      'must be a synth sound',
    ],
    [
      'rule 6: default sound does not exist',
      'manifest-default-sound-unknown.json',
      'is not a sound',
    ],
    [
      'rule 6: default background does not exist',
      'manifest-default-bg-unknown.json',
      'neither plain nor a background',
    ],
    ['rule 7: duplicate id', 'manifest-duplicate-id.json', 'duplicate id: chime'],
    [
      'rule 1: inherited-looking key is an unexpected own property',
      'manifest-inherited-property.json',
      'unexpected property constructor',
    ],
  ])('%s', (_name, file, expected) => {
    expect(run(file).join('\n')).toContain(expected);
  });

  it('fails closed on a schema keyword it does not implement', () => {
    const unknown = readJson(join(FIXTURES, 'bad', 'schema-unknown-keyword.json')) as Obj;
    expect(schemaErrors({}, false, unknown).join('\n')).toContain(
      'unsupported schema keyword propertyNames',
    );
  });

  it.each([
    ['a type it does not implement', { type: 'number' }, 'unsupported schema type number'],
    ['a type list', { type: ['string', 'null'] }, 'unsupported schema type list'],
    [
      'additionalProperties as a schema',
      { additionalProperties: { type: 'string' } },
      'unsupported additionalProperties value',
    ],
    [
      'unevaluatedProperties as a schema',
      { unevaluatedProperties: {} },
      'unsupported unevaluatedProperties value',
    ],
  ])('fails closed on %s', (_name, sub, expected) => {
    expect(schemaErrors({}, false, sub as Obj).join('\n')).toContain(expected);
  });

  it('does not treat inherited properties as present', () => {
    expect(schemaErrors({}, false, { required: ['toString'] }).join('\n')).toContain(
      'missing required property toString',
    );
    const inherited = Object.create({ id: 'x' }) as Obj;
    expect(schemaErrors(inherited, false, { required: ['id'] }).join('\n')).toContain(
      'missing required property id',
    );
    expect(() => schemaErrors({}, false, { $ref: '#/toString' })).toThrow('Unresolvable $ref');
    expect(() => schemaErrors({}, false, { $ref: '#/a/b' })).toThrow('Unresolvable $ref');
  });

  it.each([
    ['rule 4: row missing', 'ASSETS-missing-row.md', 'ASSETS.md has no row for chime'],
    ['rule 4: row with no entry', 'ASSETS-extra-row.md', 'row with no manifest entry: ghost'],
    ['rule 4: licence differs', 'ASSETS-wrong-licence.md', 'licence is "CC-BY-4.0"'],
    [
      'rule 4: source differs',
      'ASSETS-wrong-source.md',
      'source is "https://kenney.nl/assets/other"',
    ],
    ['rule 4: title differs', 'ASSETS-wrong-title.md', 'title is "Chimes"'],
    ['rule 4: author differs', 'ASSETS-wrong-author.md', 'author is "Someone else"'],
  ])('%s', (_name, mdFile, expected) => {
    expect(run('../good/manifest.json', mdFile).join('\n')).toContain(expected);
  });

  it('flags duplicate rows and backticked ids parse', () => {
    const doc = goodManifest as Doc;
    const dup = `${goodMd}| \`chime\` | Chime | Chronograph contributors | original | CC0-1.0 | - |\n`;
    expect(assetsMdErrors(doc, dup).join('\n')).toContain('2 rows for chime');
  });
});

describe('shipped assets', () => {
  const manifest = readJson(join(REPO, 'src/assets/manifest.json'));
  const md = readText(join(REPO, 'ASSETS.md'));

  it('passes rules 1-4, 6 and 7 (counts are completed in F6e)', () => {
    expect(allErrors(manifest, REPO, md, true)).toEqual([]);
  });

  it('only ships files that sit under the three asset directories', () => {
    for (const ref of fileRefs(manifest as Doc)) {
      expect(statSync(join(REPO, ref.file)).isFile()).toBe(true);
      expect(relative(REPO, join(REPO, ref.file))).toBe(ref.file);
    }
  });
});
