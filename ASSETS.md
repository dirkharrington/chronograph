# Assets

Every bundled sound, photo, font and icon is CC0, public domain, or (fonts only) OFL-1.1. This file lists each one with its
origin. `src/assets/manifest.json` is the source of truth; `tests/assets/assets.test.ts` fails if a row here and the manifest
disagree on id, title, author, source or licence. Approved sources and processing rules: section 9 of
`docs/architecture/chronograph.md`.

| id | Title | Author | Source | Licence | Modifications |
|---|---|---|---|---|---|
| chime | Chime | Chronograph contributors | original | CC0-1.0 | Synthesised in code (src/audio/synthRecipes.ts) |
| soft-bell | Soft bell | Chronograph contributors | original | CC0-1.0 | Synthesised in code (src/audio/synthRecipes.ts) |
| beeper | Beeper | Chronograph contributors | original | CC0-1.0 | Synthesised in code (src/audio/synthRecipes.ts) |
| pulse | Pulse | Chronograph contributors | original | CC0-1.0 | Synthesised in code (src/audio/synthRecipes.ts) |
| arpeggio | Rising arpeggio | Chronograph contributors | original | CC0-1.0 | Synthesised in code (src/audio/synthRecipes.ts) |
| wood-block | Wood block | Chronograph contributors | original | CC0-1.0 | Synthesised in code (src/audio/synthRecipes.ts) |
| marimba | Marimba | Chronograph contributors | original | CC0-1.0 | Synthesised in code (src/audio/synthRecipes.ts) |
| icon-source | App icon (SVG source) | Chronograph contributors | original | CC0-1.0 | Drawn by hand as SVG for this repo |
| icon-192 | App icon 192 px | Chronograph contributors | original | CC0-1.0 | Rendered from icon.svg at 512 px (macOS qlmanage), resized to 192 px (sips) |
| icon-512 | App icon 512 px | Chronograph contributors | original | CC0-1.0 | Rendered from icon.svg at 512 px (macOS qlmanage) |
| icon-maskable | Maskable app icon 512 px | Chronograph contributors | original | CC0-1.0 | Same artwork as icon.svg without rounded corners, full-bleed background, artwork inside the central 80 percent; rendered with macOS qlmanage |
| favicon | Favicon | Chronograph contributors | original | CC0-1.0 | Simplified version of icon.svg for small sizes, drawn by hand as SVG |
| figtree | Figtree | Erik Kennedy | https://github.com/erikdkennedy/figtree | OFL-1.1 | None; bundled from the npm package @fontsource-variable/figtree (not yet installed; the font is wired in a later task) |
