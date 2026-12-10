---
name: asset-schema-checker
description: tests/assets uses a hand-written JSON-Schema checker instead of Ajv; known silent-pass gaps to re-check when contracts/assets.schema.json changes
metadata:
  type: project
---

The asset test (F6a) validates manifest.json with a hand-written 2020-12 subset checker, not Ajv as design section 9 says.
**Why:** avoids a new devDependency; it covered every keyword the schema used at 1.0.0 (verified 2026-12-10).
**How to apply:** on any contract change to assets.schema.json, check the checker. Gaps found 2026-12-10: unknown keywords and `type` values other than string/integer/object/array pass silently; `additionalProperties:false` lets prototype-named keys (`toString`, `constructor`) through because it uses `key in props`; no duplicate-id check. If a gap recurs, ask for a keyword allow-list assertion in the test rather than a note. Related: [[scanner-quirks]].
