---
name: asset-schema-checker
description: tests/assets uses a hand-written JSON-Schema checker instead of Ajv; fail-closed status and remaining silent-pass gaps to re-check when contracts/assets.schema.json changes
metadata:
  type: project
---

The asset test (F6a) validates manifest.json with a hand-written 2020-12 subset checker, not Ajv as design section 9 says.
**Why:** avoids a new devDependency.
**How to apply:** on any contract change to assets.schema.json, check the checker.

- Gaps found 2026-12-10 (F6a): unknown keywords/types passed silently, `key in props` let `toString`/`constructor` through, no duplicate-id check. All fixed in F6f (edfbd19): keyword and type allow-list, Object.hasOwn everywhere, rule 7 unique ids, unresolvable `$ref` throws.
- Remaining gap after F6f (raised Low on 3ba4e88, 2026-12-10, owner frontend): the allow-list errors are emitted during data evaluation, so they are inverted or absorbed inside `not`, a failing `if`, or one `oneOf` branch (probed: `{not:{propertyNames:..}}`, `oneOf:[{format:..},{..}]`, `if:{dependentRequired:..}` all pass). Malformed keyword values (`minimum:"5"`, non-array `enum`/`required`) are also ignored. The 1.2.0 schema uses no unsupported keyword anywhere (static walk), so no live bypass. Fix asked for: a one-off static walk of the whole schema (incl. `$defs`, combinators) asserting allow-listed keywords and value types, as its own test.
- If this reappears, insist on the static-walk test rather than another note. Related: [[scanner-quirks]].
