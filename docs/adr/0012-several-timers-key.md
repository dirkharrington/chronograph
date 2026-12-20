# ADR 0012: Several timers live in a new key, `chronograph.timers`, and every change re-reads it first

- Status: Accepted by the user 2026-12-20 (backlog B16, contract 2.0.0)
- Date: 2026-12-20

## Context

B16 lets up to 4 timers run at once (user decisions, 2026-12-20). `chronograph.active` v1 holds exactly one timer and no
id. The constraints are those of ADR 0003, 0007 and 0009:

- Every shipped `decode` is an exact allow-list, so nothing can be added to the v1 shape.
- An older app version can stay open in another tab after an update, and a deploy can be rolled back.
- A payload with a newer version reads as the fallback, and the lazy gate refuses every write and remove on it.
- Until now a whole-key, last-writer-wins write was harmless, because there was only one timer to lose. With several, a
  tab that writes an out-of-date list deletes a timer another tab started, and that alarm never rings.

## Options: where the timers live

1. **`chronograph.active` v2 with a list** (the route in design 5). One key. But while a v2 value is stored, an older
   tab, or a rolled-back site, shows "Ready" and can't save. A timer started there lives only in that tab's memory, and
   the next `storage` event makes the tab adopt idle and drop it without a word. After a rollback, one paused timer left
   in v2 would stop the old version saving any timer until the next release.
2. **One key per slot or per timer** (`chronograph.timer.<id>`). Two tabs starting different timers never collide. But
   `PersistedKey` and `KEY_NAMES` are fixed lists, `KeyValueBackend` can't enumerate, the cap of 4 can't be enforced in
   one write, and several stray keys need cleaning up.
3. **Keep the first timer in `active` v1 and the rest in a new key.** An older tab keeps showing the first timer. But
   when the first one stops, another has to move between the keys, the v1 one has no id, and every reader must merge two
   keys. An older tab's Stop would act on whichever timer happens to be first.
4. **A new key `chronograph.timers` v1 holding the whole list**, with `chronograph.active` v1 read only to import a
   timer that an older version left or writes.

## Options: two tabs changing timers at once

- a. **Last writer wins from memory** (today). Loses a timer whenever a tab is behind, for example after being frozen.
- b. **Web Locks around every change.** The lock is asynchronous, so Start would no longer happen inside the click:
  audio activation, focus and the stored value would all come later. The spec also doesn't promise that a localStorage
  read inside the lock sees another process's last write.
- c. **Re-read, apply one action by id, write, in one synchronous step**, plus a check that a timer this tab has just
  started is still there.

## Decision

**Option 4 with option c.**

`chronograph.timers` v1 is `{ version: 1, items: [{ id, timer, state }] }`, 1 to 4 items in start order, with `timer`
and `state` exactly as in `ActiveTimerV1`. No timers: the key is removed, never written empty. The guard is an exact
allow-list: more than 4 items, a bad UUID, an unknown field or any invalid item makes the whole key fall back to `[]`, as
for recents and pins. A repeated id keeps the first item.

**Ids** are `crypto.randomUUID()` at start and never reused, so an action from a tab that is behind finds its own timer
or does nothing. It can't hit a different timer that took the same place.

**Importing `chronograph.active`** (at boot, on its `storage` event and on wake, and only while no newer version owns
`chronograph.timers`): if it holds a timer and there is room, restore it as ADR 0002 says, add it, write
`chronograph.timers`, then remove `chronograph.active`. The id comes from the payload (`legacyTimerId`: its end time, or
the time left when paused, plus a hash of its duration and label), so two new tabs importing the same timer produce the
same id and the guard keeps one, while two different paused timers with the same time left get different ids. If that id
is already held, `chronograph.active` is removed only when the held timer has the same label and duration. With 4 timers
already held it stays where it is, and the older tab keeps running it. This version never writes `chronograph.active`.

**Every change** (a button, a start, a tick that rings something) re-reads `chronograph.timers`, keeps what it finds,
applies the one action by id and writes the result, with nothing asynchronous in between. A wake re-reads too. A storage
event for the key is only a signal to re-read: its delivered value is never adopted, so a late event can't roll back a
newer write.

**Start guard.** The gap left is two tabs writing within the few milliseconds a write takes to reach the other process.
A tab remembers every timer it started in the last 2 s, and forgets one as soon as it stops or replaces it itself. On
every read (a change, an event or a wake), any of them missing from the stored list that the tab still holds is added
back with the state the tab holds for it now, and the list is written. So a tab that starts two timers in quick
succession over another tab's stale write keeps both, and a timer the user stopped never comes back. If the list is
already full, the normal "4 timers" message shows once for that timer, and the timer is still in the recents.

**Newer versions.** `AppStorage` gains `ownedByNewer(key)`. While a newer version owns `chronograph.timers`, this
version keeps the timers it holds in memory and ignores the stored value, so a future v2 can't silently drop a running
alarm as option 1 would have today.

## How each reader behaves

| Situation | Result |
|---|---|
| Upgrade with a timer running, paused or ringing | Imported at the first boot; same end time, same ring and missed rules |
| Older tab open beside a new one | The new tab takes over the older tab's timer. The older tab shows "Ready", so its "New version ready" toast can appear |
| Timer started in that older tab | It moves to the new tab at once and rings there. With 4 already held it stays in the older tab and rings there |
| Rollback | The old version shows "Ready" and works normally on `chronograph.active`. `chronograph.timers` is left intact; after the next release those timers come back, ring if they ended up to 60 min ago, or show as finished |
| "Reset saved data" | Removes both keys. From an older tab it leaves `chronograph.timers` (harmless, as ADR 0007) |

## Consequences

- With one timer the app stores a different key than before. The only visible effect is in an older tab, which shows
  "Ready" instead of mirroring the timer.
- A stop in one tab in the same few milliseconds as a ring in another can bring the stopped timer back. It is visible and
  a second Stop ends it. The design prefers an extra alarm to a missing one.
- Each change costs one more read and parse of at most about 1 kB. Display ticks that change nothing don't read.
- `PersistedKey['key']` and `KEY_NAMES` gain `'chronograph.timers'`; the conformance test gains `timers.*` fixtures.
  `activeKey` stays, for import only. Dropping it later needs its own decision once older tabs can't exist.
- Undoing this means moving a list back into a key that holds one timer, so the layout is hard to reverse. Hence this
  ADR.
