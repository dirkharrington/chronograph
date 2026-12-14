# ADR 0009: Pinned timers live in a new key, `chronograph.pins` (presets in a sibling key)

- Status: Proposed (backlog B4 and B7, contract 1.13.0)
- Date: 2026-12-13

## Context

B4 lets the user pin a recent timer so it never drops off the list. The pin has to be stored, and the backlog assumed
"recents v2 with a migration". The constraints are the ones in ADR 0007:

- `recentsKey.decode` is an exact allow-list. `exactRecord` rejects an item with an unknown `pinned` property, and that
  makes the whole key invalid, so it reads as `[]`. The guard also rejects the whole key when `lastUsedAtMs` isn't
  non-increasing, which a pinned-first order would break.
- Older app versions stay open in other tabs after an update ("Reload" in the update toast reloads only that tab).
  `RecentsStore` follows `onExternalChange` and writes its whole list on every start and delete.
- An older tab's `addRecent` caps the list at 10 by recency and knows nothing about pins.

## Options

1. **A `pinned` field on recents v1 items.** An older tab's guard rejects the whole key and shows no recents. Its next
   start writes a one-item list, which wipes every recent, pinned ones included. Rejected.
2. **`chronograph.recents` v2 with `migrations[1]`.** Nothing is wiped, because the lazy gate stops older tabs from
   writing. But an older tab reads v2 as "newer": it shows an empty list, Alt+1-0 do nothing, and it records nothing.
   A rollback of the deployed site would leave every user with an empty recents list until the next release.
3. **A key of pinned ids only (`{version:1, ids:[uuid]}`), recents unchanged.** An older tab keeps writing
   `chronograph.recents`, and its 10-item cap drops the pinned recents when 10 newer timers start. The ids are then left
   pointing at nothing, so the pinned timers are lost. Rejected: this fails the one thing B4 promises.
4. **A key of whole pinned timers, `chronograph.pins` v1.** Pinning *moves* a timer out of `chronograph.recents` and
   into `{version:1, items:[{id, label, durationSeconds}]}`. `chronograph.recents` stays v1 and holds unpinned timers
   only. Older versions don't know the key: `AppStorage` ignores its storage events (`KEY_NAMES`), and they never read,
   write or remove it.

## Decision

Option 4. `chronograph.pins` v1 is `{ version: 1, items: SavedTimerV1[] }` with at most 10 items in display order.
`SavedTimerV1` is `{ id, label, durationSeconds }`, the same item rules as recents but without `lastUsedAtMs`. The
guard is an exact allow-list. It dedupes on id or merge key and keeps the first; there is no order rule. Absent or
invalid, it reads as `[]`. `chronograph.recents` is unchanged and needs no migration.

`RecentsStore` stays the one store the UI reads. It follows both keys and shows one list: pinned timers first, then
unpinned recents that don't match a pinned timer by id or merge key. When an action changes both keys, the key that
gains the timer is written first, so any state another tab sees in between has a duplicate, which the display hides, and
is never missing a timer (design 3.4).

How older tabs behave:

- They show the unpinned recents and no pinned timers. They can't drop, unpin or overwrite a pin.
- If an older tab starts a pinned timer, it adds a duplicate to `chronograph.recents`. This version hides it and removes
  it the next time it writes recents.
- "Reset saved data" in an older tab leaves `chronograph.pins`, as it leaves `chronograph.display` (ADR 0007). That's
  harmless.
- A rollback leaves the key unused and intact, and the pins come back with the next release.

**B7 (editable presets)** shares this change through a sibling key, `chronograph.presets` v1 (`{ version: 1, items:
SavedTimerV1[] }`, 0 to 8 items), in the same contract version (1.13.0) and with the same guard helper. Absent or
invalid, it reads as the built-in presets. It doesn't go inside `chronograph.pins`, for three reasons: B4 and B7 can
then be agreed or dropped separately, each list has its own cap and fallback, and a later change to one list never
needs a version bump that would hide the other from older tabs. Older tabs show the built-in chips and never write
the key. This is how B4 and B7 "share one storage change", and it replaces the backlog's "shared version bump".

## Consequences

- No migration and no version bump. Existing users start with nothing pinned.
- Older tabs never lose or damage pins, and they keep a working recents list.
- One user action can write two keys, and another tab gets two storage events. The write order and display dedupe make
  every in-between state correct, with no flicker that drops a card.
- `PersistedKey['key']` and `KEY_NAMES` gain `'chronograph.pins'` (and `'chronograph.presets'` with B7). ErrorBoundary
  "Reset saved data" force-removes them too. A null-key storage event delivers `[]` for pins and the built-in presets.
- With every place pinned, starts are still recorded in `chronograph.recents` (older tabs see them) but aren't shown.
  T11 states this. Unpinning shows them again, and "Reset saved data" clears them.
- Undoing this later means migrating pins back into recents v2, so the key layout is hard to reverse. Hence this ADR.
