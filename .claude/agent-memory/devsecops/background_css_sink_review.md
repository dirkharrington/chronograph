---
name: background-css-sink-review
description: F13 Background CSSOM sink (--bg-image/--bg-position) reviewed PASS; why it is safe and the one residual test gap
metadata:
  type: project
---

F13 (ab34d00, reviewed 2026-12-11, PASS WITH NOTES) sets the background photo via `el.style.setProperty('--bg-image', url(JSON.stringify(photo.url)))`.

Why safe: settings.backgroundId is only a lookup key (`findBackground` uses `===` on manifest ids; settingsStore also normalizes unknown ids to the default), so only bundled Vite-hashed URLs reach CSS. JSON.stringify escapes `"` and `\` (valid CSS escapes) so the quoted url() can't be broken out of; setProperty parses the value in isolation so no extra declarations. objectPosition is limited by the assets.schema.json pattern (`^(\d{1,3}% \d{1,3}%|center|top|bottom|left|right)$`), which the asset checker test enforces.

**Why:** Any future change that lets a user-supplied string (custom background upload, URL setting) reach `--bg-image` would undo all of this.
**How to apply:** If a later branch adds custom backgrounds or a free-text background setting, re-review this sink (ASVS 5.3.x). Residual Low gap: Background.test.tsx has no unknown-id case (the store-level normalization covers it). See [[asset-schema-checker]].
