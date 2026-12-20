---
name: b28-preset-buttons-review
description: B28 6dc68c8 PASS - preset row CSS-only ellipsis; how full names reach AT; keyboard/touch sighted users see truncated label (Info)
metadata:
  type: project
---
B28 (6dc68c8 vs a4c4dbb) PASS on 2026-12-15. CSS-only: `.presetText` flex 1 1 0 + ellipsis, `.presetRow .button` flex none, `.presetRow .presetInput` flex 1 1 0; new e2e/preset-buttons.spec.ts imports from ./fixtures. All 5 scanners clean.

**Why PASS:** text-overflow ellipsis leaves the full text in the DOM/AT tree; span also has `title={presetChipText}`; Edit/Remove buttons and edit input carry `aria-label` with full `presetSpokenName` (PresetsEditor.tsx ~182-202).

**How to apply:** Info residual - `title` is mouse-only, so sighted keyboard/touch users see a truncated label until they press Edit (input shows full text). Re-check if presets get a non-editable or read-only mode. See [[settings-dialog-review]].
