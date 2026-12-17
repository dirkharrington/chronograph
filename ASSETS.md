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
| favicon-progress-0 | Tab icon, just started (count up) | Chronograph contributors | original | CC0-1.0 | Drawn by hand as SVG for this repo; colours from theme tokens |
| favicon-progress-1 | Tab icon, 1 of 8 left | Chronograph contributors | original | CC0-1.0 | Drawn by hand as SVG for this repo; colours from theme tokens |
| favicon-progress-2 | Tab icon, 2 of 8 left | Chronograph contributors | original | CC0-1.0 | Drawn by hand as SVG for this repo; colours from theme tokens |
| favicon-progress-3 | Tab icon, 3 of 8 left | Chronograph contributors | original | CC0-1.0 | Drawn by hand as SVG for this repo; colours from theme tokens |
| favicon-progress-4 | Tab icon, 4 of 8 left | Chronograph contributors | original | CC0-1.0 | Drawn by hand as SVG for this repo; colours from theme tokens |
| favicon-progress-5 | Tab icon, 5 of 8 left | Chronograph contributors | original | CC0-1.0 | Drawn by hand as SVG for this repo; colours from theme tokens |
| favicon-progress-6 | Tab icon, 6 of 8 left | Chronograph contributors | original | CC0-1.0 | Drawn by hand as SVG for this repo; colours from theme tokens |
| favicon-progress-7 | Tab icon, 7 of 8 left | Chronograph contributors | original | CC0-1.0 | Drawn by hand as SVG for this repo; colours from theme tokens |
| favicon-progress-8 | Tab icon, 8 of 8 left | Chronograph contributors | original | CC0-1.0 | Drawn by hand as SVG for this repo; colours from theme tokens |
| favicon-alert | Tab icon, alert | Chronograph contributors | original | CC0-1.0 | Drawn by hand as SVG for this repo; colours from theme tokens |
| moss-forest-floor | Moss-covered forest floor | Wilfredo Rodríguez (Wilfredor) | https://commons.wikimedia.org/wiki/File:Moss-covered_forest_floor_in_the_Parc_national_de_la_Jacques-Cartier.jpg | CC0-1.0 | Resized to 1920 px long edge, WebP q45, metadata stripped (sharp, scripts/process-backgrounds.js); 320 px thumbnail, WebP q75. |
| misty-mountains | Misty mountains | NPS / N. Lewis (Shenandoah National Park) | https://commons.wikimedia.org/wiki/File:Misty_Mountains_(29990500236).jpg | LicenseRef-US-Gov-PD | Resized to 1920 px long edge, WebP q75, metadata stripped (sharp, scripts/process-backgrounds.js); 320 px thumbnail, WebP q75. |
| kenai-fjords | Kenai Fjords coast | Victoria Stauffenberg / NPGallery (National Park Service) | https://commons.wikimedia.org/wiki/File:Kenai_Fjords_National_Park_(acefdad4-3a29-4c7c-a1fb-0d839866c6f2).jpg | LicenseRef-US-Gov-PD | Resized to 1920 px long edge, WebP q75, metadata stripped (sharp, scripts/process-backgrounds.js); 320 px thumbnail, WebP q75. |
| mavora-lake | Mavora Lake | Paul Stewart | https://commons.wikimedia.org/wiki/File:Mavora_Lake_South.jpg | CC0-1.0 | Cropped the 10340x2702 panorama to a centred 16:9 region (4804x2702). Resized to 1920 px long edge, WebP q75, metadata stripped (sharp, scripts/process-backgrounds.js); 320 px thumbnail, WebP q75. |
| desert-dunes | Morning light on dunes | NPS / Patrick Myers (Great Sand Dunes National Park and Preserve) | https://commons.wikimedia.org/wiki/File:Morning_Light_on_Dunes_(50365974052).jpg | LicenseRef-US-Gov-PD | Resized to 1920 px long edge, WebP q75, metadata stripped (sharp, scripts/process-backgrounds.js); 320 px thumbnail, WebP q75. |
| earth-airglow | Earth's horizon with airglow | NASA / Jonny Kim | https://images.nasa.gov/details/iss073e0780028 | LicenseRef-US-Gov-PD | Resized to 1920 px long edge, WebP q75, metadata stripped (sharp, scripts/process-backgrounds.js); 320 px thumbnail, WebP q75. |
| milky-way | Starstruck: the Milky Way | NASA (Artemis II) | https://images.nasa.gov/details/art002e012588 | LicenseRef-US-Gov-PD | Resized to 1920 px long edge, WebP q70, metadata stripped (sharp, scripts/process-backgrounds.js); 320 px thumbnail, WebP q75. |
| figtree | Figtree | Erik Kennedy | https://github.com/erikdkennedy/figtree | OFL-1.1 | None; bundled from the npm package @fontsource-variable/figtree (not yet installed; the font is wired in a later task) |
