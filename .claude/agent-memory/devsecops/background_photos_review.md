---
name: background-photos-review
description: F6c background photos + sharp devDependency review (b3831dd, 2026-12-11) - provenance checks, metadata-strip method, sharp supply-chain facts, open Info notes
metadata:
  type: project
---

F6c (b3831dd, 2026-12-11): PASS WITH NOTES. 7 photos (4 Commons: 2 CC0 + 3 PD-USGov-NPS incl. kenai via NPGallery; 2 NASA images.nasa.gov).

How it was verified (reuse for new photos):
- Metadata: RIFF chunk listing (python, `-I`) showed every WebP and thumb is a lone `VP8 ` chunk, no VP8X/EXIF/XMP/ICCP; sizes match the RIFF header, no trailing bytes. `file` gives the real dims; the asset test checks sha/bytes but NOT width/height, so check dims by hand.
- Licences: Commons file pages (CC-Zero / "PD US NPS" category), NASA via `images-api.nasa.gov/search?nasa_id=<id>` (the /details page is a SPA), NPGallery via `npgallery.nps.gov/AssetDetail/<guid>` ("Constraints: Public domain:Full Granting Rights"). Viewed the NASA/NPS frames (sips to png) for people and insignia.
- sharp 0.35.6: dev-only, no install/postinstall script, prebuilt binaries via optional `@img/*` packages, `npm audit signatures` shows provenance attestations for sharp, @img/sharp-darwin-arm64 and the libvips binary. CI runs `npm ci --ignore-scripts`. The libvips binaries are LGPL-3.0-or-later (dev-only, so report-only under D4). Bundle check: the build has no sharp or libvips code; at that commit the photos were not yet imported by src.

Open Info notes (owner in brackets):
- scripts/process-backgrounds.js does not validate `id`, so `../x=in.jpg` writes outside src/assets/backgrounds; dev-only, args come from the operator (ux-frontend).
- ThirdPartySourceUrl accepts any path on an approved host, not just file pages (architect, contract).
- moss-forest-floor is q45 to fit the 500 kB budget, against the design's "about 75"; the deviation is documented in its modifications field.

**How to apply:** for the next photo batch, run the same checks. If unvalidated ids show up in another dev script, ask for a lint/test check rather than a note. Related: [[asset-schema-checker]], [[open-security-notes]].
