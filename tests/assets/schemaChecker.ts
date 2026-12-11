/**
 * Minimal JSON Schema (2020-12) checker: only the keywords assets.schema.json uses.
 * Shared by the asset enforcement tests and the whole-schema walk.
 */
export type Obj = Record<string, unknown>;
export interface Outcome {
  errors: string[];
  evaluated: Set<string>;
}
export const isObj = (v: unknown): v is Obj =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Keywords that annotate or organise but never constrain data. */
export const ANNOTATION_KEYWORDS = new Set([
  '$schema',
  '$id',
  '$comment',
  '$defs',
  'title',
  'description',
  'examples',
  'default',
  'x-contract-version',
  'x-data-class',
]);
/** Keywords this checker enforces. Anything else (not `x-*`) makes the check fail, never pass. */
export const IMPLEMENTED_KEYWORDS = new Set([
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
export const IMPLEMENTED_TYPES = new Set(['string', 'integer', 'object', 'array']);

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

export function resolveRef(root: Obj, ref: string): Obj {
  let node: unknown = root;
  for (const key of ref.slice(2).split('/')) {
    if (!isObj(node) || !Object.hasOwn(node, key)) throw new Error(`Unresolvable $ref ${ref}`);
    node = node[key];
  }
  return node as Obj;
}

export function check(schema: Obj, data: unknown, root: Obj, path: string): Outcome {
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

// ---------------------------------------------------------------------------
// Whole-schema walk (F6g): every subschema, whether or not a manifest path reaches it.
// ---------------------------------------------------------------------------
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const isNonNegInt = (v: unknown): boolean => Number.isInteger(v) && (v as number) >= 0;

/** Keywords whose value is a map of name to subschema. */
const SCHEMA_MAPS = ['properties', '$defs'] as const;
/** Keywords whose value is a single subschema. */
const SCHEMA_SINGLE = ['items', 'not', 'if', 'then', 'else'] as const;
/** Keywords whose value is a non-empty array of subschemas. */
const SCHEMA_LISTS = ['allOf', 'oneOf', 'anyOf'] as const;
/** Keywords whose value is a boolean or a subschema. */
const SCHEMA_OR_BOOL = ['additionalProperties', 'unevaluatedProperties'] as const;
const NON_NEG_INT_KEYWORDS = ['minLength', 'maxLength', 'minItems', 'maxItems'] as const;
const FINITE_KEYWORDS = ['minimum', 'maximum'] as const;

/** Escape a key for use in a JSON pointer (RFC 6901). */
const ptr = (base: string, key: string | number): string =>
  `${base}/${String(key).replaceAll('~', '~0').replaceAll('/', '~1')}`;

function keywordErrors(
  schema: Obj,
  at: string,
  root: Obj,
  dataClasses: readonly string[],
): string[] {
  const errors: string[] = [];
  const bad = (key: string, why: string): void => {
    errors.push(`${ptr(at, key)}: ${why}`);
  };
  for (const key of Object.keys(schema)) {
    if (!IMPLEMENTED_KEYWORDS.has(key) && !ANNOTATION_KEYWORDS.has(key)) {
      bad(key, `unsupported schema keyword ${key}`);
    }
  }
  const has = (key: string): boolean => Object.hasOwn(schema, key);
  if (has('type')) {
    const t = schema.type;
    const ok = (v: unknown): boolean => typeof v === 'string' && IMPLEMENTED_TYPES.has(v);
    if (!(ok(t) || (Array.isArray(t) && t.length > 0 && t.every(ok)))) {
      bad('type', 'type must be an implemented type name or a non-empty array of them');
    }
  }
  if (has('required')) {
    const r = schema.required;
    if (
      !Array.isArray(r) ||
      !r.every((x) => typeof x === 'string') ||
      new Set(r).size !== r.length
    ) {
      bad('required', 'required must be an array of unique strings');
    }
  }
  if (has('enum') && !(Array.isArray(schema.enum) && schema.enum.length > 0)) {
    bad('enum', 'enum must be a non-empty array');
  }
  if (has('pattern')) {
    let ok = typeof schema.pattern === 'string';
    if (ok) {
      try {
        new RegExp(schema.pattern as string, 'u');
      } catch {
        ok = false;
      }
    }
    if (!ok) bad('pattern', "pattern must be a string that compiles with new RegExp(p, 'u')");
  }
  for (const key of NON_NEG_INT_KEYWORDS) {
    if (has(key) && !isNonNegInt(schema[key])) bad(key, `${key} must be a non-negative integer`);
  }
  for (const key of FINITE_KEYWORDS) {
    if (has(key) && !(typeof schema[key] === 'number' && Number.isFinite(schema[key]))) {
      bad(key, `${key} must be a finite number`);
    }
  }
  for (const key of SCHEMA_OR_BOOL) {
    if (has(key) && typeof schema[key] !== 'boolean' && !isObj(schema[key])) {
      bad(key, `${key} must be a boolean or a schema`);
    }
  }
  for (const key of SCHEMA_SINGLE) {
    if (has(key) && !isObj(schema[key])) bad(key, `${key} must be a schema object`);
  }
  for (const key of SCHEMA_LISTS) {
    const v = schema[key];
    if (has(key) && !(Array.isArray(v) && v.length > 0 && v.every(isObj))) {
      bad(key, `${key} must be a non-empty array of schemas`);
    }
  }
  for (const key of SCHEMA_MAPS) {
    if (has(key) && !(isObj(schema[key]) && Object.values(schema[key]).every(isObj))) {
      bad(key, `${key} must be an object of schemas`);
    }
  }
  if (has('$ref')) {
    const ref = schema.$ref;
    let ok = typeof ref === 'string' && /^#\/\$defs\/[^/]+$/.test(ref);
    if (ok) {
      try {
        resolveRef(root, ref as string);
      } catch {
        ok = false;
      }
    }
    if (!ok) bad('$ref', '$ref must be #/$defs/<name> and resolve');
  }
  if (has('x-data-class') && !dataClasses.includes(schema['x-data-class'] as string)) {
    bad('x-data-class', `x-data-class must be one of ${JSON.stringify(dataClasses)}`);
  }
  if (has('x-contract-version')) {
    const v = schema['x-contract-version'];
    if (!(typeof v === 'string' && SEMVER.test(v))) {
      bad('x-contract-version', 'x-contract-version must be a semver string');
    }
  }
  return errors;
}

/**
 * Walk every subschema of `root` and report keywords the checker does not implement and values of
 * the wrong type. Each error starts with the JSON pointer of the offender. Uses Object.keys and
 * Object.hasOwn throughout so inherited or `__proto__` keys are never treated as present.
 */
export function walkSchema(
  schema: Obj,
  root: Obj,
  dataClasses: readonly string[],
  at = '',
): string[] {
  const errors = keywordErrors(schema, at, root, dataClasses);
  const descend = (sub: unknown, where: string): void => {
    if (isObj(sub)) errors.push(...walkSchema(sub, root, dataClasses, where));
  };
  for (const key of SCHEMA_MAPS) {
    const map = Object.hasOwn(schema, key) ? schema[key] : undefined;
    if (isObj(map)) {
      for (const name of Object.keys(map)) descend(map[name], ptr(ptr(at, key), name));
    }
  }
  for (const key of [...SCHEMA_SINGLE, ...SCHEMA_OR_BOOL]) {
    if (Object.hasOwn(schema, key)) descend(schema[key], ptr(at, key));
  }
  for (const key of SCHEMA_LISTS) {
    const list = Object.hasOwn(schema, key) ? schema[key] : undefined;
    if (Array.isArray(list)) list.forEach((sub, i) => descend(sub, ptr(ptr(at, key), i)));
  }
  return errors;
}
