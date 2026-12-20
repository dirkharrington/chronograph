---
name: b20-b18-display-review
description: B20 progress direction + B18 background rotation (3371b21, contract 1.12.0) PASS; displayKey guard, rotation timer bounds, crossfade contrast reasoning
metadata:
  type: project
---

Reviewed feat/b20-b18-display at 3371b21 (base 603fff8) on 2026-12-14: PASS, Info only.

- `contracts`/`docs` diff vs base empty (19cbb6d undid the B4 sweep from 05eea2a).
- displayKey decode: exactRecord + enum interval + intIn(anchor, 0, MAX_EPOCH_MS) + isAssetId (format only). The manifest check is in settingsStore repairRotation (unknown id becomes the first photo; no photos means rotation null). The contract fixture `display.rotating-unknown-id` is valid by design.
- Background rotation: one scheduler timeout at a time, never re-armed while hidden (onWake catches up), and at most 2 layers even if animationend never fires (reduced motion, hidden tab). Photo URL only via findBackground(manifest). App data-bg="photo" while rotating is safe because rotation is null when there are no photos.
- Crossfade contrast: white text, opaque layers, sRGB blend. Per-pixel luminance is convex in alpha, and so is the mean of the top 5%, so the worst case is at an endpoint (single photo), not at 50%. Forcing linear easing only changes when alpha 0.5 is reached, so the test is valid but redundant, and its "worst case is the 50% mix" comment is wrong (Info).

**How to apply:** for later rotation or crossfade changes, check the layer cap and hidden-tab re-arm first. If on-photo text ever becomes dark, the mid-fade can be the worst case, and a sweep over alpha is then needed. See [[photo-text-contrast-review]], [[background-css-sink-review]].
