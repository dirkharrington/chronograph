---
name: settings-dialog-review
description: F17 SettingsDialog review (2101dcd, 2026-12-11) - Credits safeHref scheme check, store-side validation of ids/volume, notifier gesture; PASS WITH NOTES
metadata:
  type: project
---

F17 SettingsDialog (branch worktree-agent-a4788e08fb0c930b2, head 2101dcd) reviewed 2026-12-11: PASS WITH NOTES.

- Credits link sink: `safeHref` = `/^https:\/\//i` anchored, no trim. Node probe: javascript:, data:, //host, leading space/tab, http:, `https:/\` all dropped; `HTTPS://` and embedded newline kept (still https). Anchor has target=_blank rel="noopener noreferrer". Source is the bundled manifest only.
- Settings writes: settingsStore.update -> repair() replaces unknown soundId/backgroundId with manifest defaults ('plain' allowed), clampVolume (finite, 0..100, rounded), theme allow-list. audio volumeToGain clamps again. So the dialog needs no own validation.
- notifier.request() is called synchronously in the switch click; requestPermission is the first await inside request(). Denied/unsupported return early (aria-disabled, no request).
- CSS: no url()/@import; the phone block is the literal MEDIA.phone string.
- Note (Info, ux-frontend): the hostile-scheme test only uses ftp:; javascript:/data:/protocol-relative/whitespace cases are untested, so a regex regression (e.g. dropping `^`) would pass.

- 2026-12-13 feat/sound-preview-bell b45e3e3: preview button -> inline static SVG bell (no href/url()), name via srOnly span + title; tokens only; scan 5/5 clean. PASS.

**Why:** If credits ever come from user input or a remote source, safeHref becomes a real XSS boundary. **How to apply:** re-review the Credits sink if manifest stops being bundle-only. Related: [[background-css-sink-review]], [[recents-ui-review]].
