---
name: contract-union-rows
description: Adding a ShortcutAction variant or a required ShortcutContext/AppServices field breaks callers' typecheck, so a "pure rules" row can't land before its wiring row
metadata:
  type: project
---

Every section-11 row must keep `lint && typecheck && test:ci` green at 100% coverage on its own. A new variant in
`ShortcutAction` makes `useGlobalShortcuts`'s if/else chain fail typecheck, and a new required field in
`ShortcutContext` or `AppServices` breaks every caller and the fake services. For B9 (2026-12-15) the keyboard row
therefore owns both `shortcuts.ts` and `useGlobalShortcuts.ts`, and the store row owns `AppServices` plus the fakes.

**Why:** B8 split "pure rules" (B8a) from "wiring" (B8c) and got away with it only because no action type was added.
**How to apply:** when a contract change widens a union or adds a required field, put the type and every caller that
must compile in the same row; mark rows ∥ only when their files are disjoint. Related: [[plan-rows-location]].
