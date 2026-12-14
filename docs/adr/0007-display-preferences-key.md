# ADR 0007: Display preferences live in a new key, `chronograph.display`

- Status: Proposed (backlog B20 and B18, contract 1.12.0)
- Date: 2026-12-13

## Context

B20 (progress bar fills up or drains down) and B18 (rotate backgrounds automatically) each add a saved setting. The
obvious place is `chronograph.settings` v1, as an optional field with a default. That doesn't work here:

- Every shipped `decode` is an exact allow-list (`exactRecord` in `src/storage/keys.ts`, `additionalProperties: false`
  in the schema): an object with one unknown property is invalid as a whole and reads as the fallback.
- Older app versions stay open in other tabs after an update: "Reload" in the update toast reloads only the calling tab
  (design 3.10), and an old tab keeps its old JavaScript until it reloads.
- `SettingsStore` follows `onExternalChange`, and `update` writes the whole snapshot.

So whatever the new code writes is read by already-shipped decoders we can't change.

## Options

1. **Optional field in `chronograph.settings` v1.** An old tab's guard rejects the whole object, so on the next storage
   event that tab switches to the default sound, background and theme, with notifications off. If the user then changes
   anything in that tab, it writes a complete v1 object built on those defaults. That loses the new field and also the
   user's real sound, background and theme. Rejected: it wipes settings.
2. **`chronograph.settings` v2 with `migrations[1]`.** The designed route (design 5). Nothing is wiped, because the lazy
   version gate stops old tabs writing. But an old tab reads v2 as "newer", so on the next storage event it falls back
   to all defaults: notifications off (a hidden old tab would ring with no notification) and the default sound and
   theme. Its own changes are then dropped without a message. A rollback of the deployed site would leave every user
   on defaults until the next release. Also `initTheme` (3.8) would need a version rule.
3. **A new key `chronograph.display` v1** holding only display preferences. Old app versions don't know the key: their
   `AppStorage` ignores its storage events (`KEY_NAMES`), never reads it and never writes or removes it. They keep
   every existing setting and simply show the default fill bar and a fixed background. A rollback leaves the key unused
   and intact.
4. **Make the settings guard tolerant of unknown fields.** Fixes only future readers; the shipped ones stay strict.
   Read-modify-write would also have to keep unknown fields, or an old writer would still drop them. Rejected.

## Decision

Option 3. `chronograph.display` v1 is `{ version: 1, progressDirection: 'fill' | 'drain', rotation: null |
{ intervalMinutes: 5 | 15 | 60, anchorAtMs, startBackgroundId } }`, with an exact allow-list guard like the other keys.
Absent or invalid, it reads as `{ progressDirection: 'fill', rotation: null }`. `chronograph.settings` is unchanged:
still v1, no migration, and `backgroundId` still holds the chosen fixed photo or `plain`.

`SettingsStore` stays the one store the UI reads. `Settings` gains `progressDirection` and `rotation`. The store reads
and follows both keys, and `update` writes each key whose fields the patch names, `chronograph.settings` first.

B20 and B18 can each be agreed or dropped. Whatever ships first defines `chronograph.display` v1, so the shared storage
task (BDa, design 11) lands the fields of every agreed feature at once. A field added to this key later needs
`chronograph.display` v2 (option 2's mechanism). Old tabs then lose only display preferences, never sound,
notifications or theme.

## Consequences

- Older app versions in other tabs behave exactly as before; nothing they do can wipe the new settings.
- Settings now sit in two keys. "Reset saved data" (ErrorBoundary) removes four keys. A reset from an old tab removes
  only its three and leaves `chronograph.display`. That is harmless: the display preferences survive, and nothing in
  them can break the app.
- A `storage` event with a null key (another tab's `clear()`) delivers the display fallback like any other key.
- `PersistedKey['key']` gains `'chronograph.display'` (contract 1.12.0). The conformance test gains `display.*`
  fixtures.
- Choosing a fixed photo while rotating writes both keys (backgroundId first, then `rotation: null`). Another tab gets
  them as two storage events; because rotation is still on after the first, it changes the photo only once.
