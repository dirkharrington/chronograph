---
name: asset-schema-checker
description: tests/assets hand-written JSON-Schema checker (schemaChecker.ts) instead of Ajv; F6g static walk added, remaining walk/check mismatches to re-check when contracts/assets.schema.json changes
metadata:
  type: project
---

The asset test (F6a) validates manifest.json with a hand-written 2020-12 subset checker, not Ajv as design section 9 says.
**Why:** avoids a new devDependency.
**How to apply:** on any contract change to assets.schema.json, check the checker.

- Gaps found 2026-12-10 (F6a): unknown keywords/types passed silently, `key in props` let `toString`/`constructor` through, no duplicate-id check. All fixed in F6f (edfbd19): keyword and type allow-list, Object.hasOwn everywhere, rule 7 unique ids, unresolvable `$ref` throws.
- Remaining gap after F6f (raised Low on 3ba4e88, 2026-12-10, owner frontend): the allow-list errors are emitted during data evaluation, so they are inverted or absorbed inside `not`, a failing `if`, or one `oneOf` branch (probed: `{not:{propertyNames:..}}`, `oneOf:[{format:..},{..}]`, `if:{dependentRequired:..}` all pass). Malformed keyword values (`minimum:"5"`, non-array `enum`/`required`) are also ignored. The 1.2.0 schema uses no unsupported keyword anywhere (static walk), so no live bypass. Fix asked for: a one-off static walk of the whole schema (incl. `$defs`, combinators) asserting allow-listed keywords and value types, as its own test.
- F6g (cbfd8c6, 2026-12-10) added walkSchema in tests/assets/schemaChecker.ts plus schemaWalk.test.ts (21 bad fixtures, real schema walked incl. unreached $defs). Closes unknown keywords and malformed values everywhere. Residual (Low, owner ux-frontend, no live bypass since 1.3.0 schema uses none): walk accepts things check() fails on at runtime, which `not`/failing `if` then absorb: `type` arrays, `additionalProperties`/`unevaluatedProperties` = true or a schema (probed: `{not:{additionalProperties:{type:'string'}}}` and `{if:{type:['string']},then:{maxLength:1}}` both walk-clean and pass bad data). Also walk compiles `pattern` with the 'u' flag but check() uses `new RegExp(p)` without it (`[^\p{Cc}]` means different things). Fix: walk's accepted set must equal check()'s implemented set (reject type lists, non-false additional/unevaluatedProperties), and check() should use the 'u' flag.
- Contract 1.4.0 (F6b review, d1494bf, 2026-12-10): `ThirdPartySourceUrl` is shared by sounds, photos and fonts, so a file sound with a commons.wikimedia.org URL validates against the schema although "no sound host is approved". The only guard for shipped sounds is rule 8 (`shippedSoundErrors` in tests/assets/assets.test.ts, run on the real manifest; also pins the 7 ids). If rule 8 is ever weakened or dropped, flag it; a per-kind host `$def` would close it in the schema.
- If this reappears, insist on the static-walk test rather than another note. Related: [[scanner-quirks]].
