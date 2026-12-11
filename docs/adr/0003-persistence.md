# ADR 0003: Persistence in localStorage with versioned payloads

- Status: Proposed (PLAN.md R5 names localStorage; this ADR records why and how)
- Date: 2026-12-10

## Context

The app persists three small things on the device: settings (about 150 bytes), the last 10 timers (about 1.5 kB at most) and
the active timer (about 200 bytes). It must restore the active timer and theme before first paint where it can, survive
schema changes between releases, and keep working when storage is blocked (private modes, disabled cookies, quota).

## Options

| Option | For | Against |
|---|---|---|
| **localStorage** | Synchronous read at boot (no flash or empty state while loading), tiny API, `storage` event gives cross-tab sync for free, trivial to fake in tests | Synchronous writes (negligible at this size), about 5 MB quota, strings only, can throw (`SecurityError`, `QuotaExceededError`) |
| IndexedDB | Async, large quota, structured data | Async boot means a loading state before restore. Needs a wrapper library or verbose code. No change events across tabs (needs BroadcastChannel). Over-sized for 2 kB |
| Cookies | none | Sent to the server on every request, which contradicts "no network data" |
| OPFS / Cache API | none | Wrong tool for key/value settings |

## Decision

- Use `localStorage` through one adapter, `createAppStorage` (`contracts/modules.md`). Nothing else touches `window.localStorage`.
- Keys are fixed and never contain a version: `chronograph.settings`, `chronograph.recents`, `chronograph.active`.
  The **payload** carries an integer `version`. Schemas: `contracts/storage.schema.json`.
- Read path per key: size check (64 KiB max, else discard) -> `JSON.parse` (never `eval`) -> require an object with an integer
  `version` -> if `version > CURRENT`, use defaults **and do not write that key** (a newer app version owns it) -> apply
  migrations `vN -> vN+1` in order -> validate with an allow-list type guard that builds a fresh object from known fields
  only -> on any failure use defaults (and overwrite on the next write).
- Write path: `JSON.stringify` of the current shape with `version: CURRENT`. Errors are caught, and the adapter switches to
  in-memory mode with `status: 'unavailable'`. The UI shows "Not saving on this device".
- Amended for contract 1.2.0 (wave-1 security review):
  - The "do not write a newer version" rule is checked against the stored value at each write and remove (lazy gate),
    not only after a read, so a key this session never read is protected too.
  - One exception: the user's explicit "Reset saved data" (ErrorBoundary) uses `forceRemove`, which deletes the keys
    whatever their version. A reset the user asked for must reset; nothing else may delete newer data.
  - Encode/stringify errors drop that write without switching to memory mode (they are bugs, not storage failures).
  - On the switch to memory mode the adapter keeps the last-known value of each key, so reads after a mid-session
    failure don't fall back to defaults.
- Availability probe at boot: get `window.localStorage` inside `try`, then write and remove `chronograph.probe`.
- Cross-tab: the adapter turns `storage` events for its keys into `onExternalChange`. Stores re-read and notify.
- Idle state deletes `chronograph.active` (no stale running timers).
- A contract test validates fixtures with Ajv against `contracts/storage.schema.json` and checks that the runtime guards
  accept and reject the same fixtures. That keeps the code and the contract in step.

## Consequences

- Boot restore is synchronous, so there's no loading UI.
- Schema changes need a migration function and a contract version bump (`contracts/CHANGELOG.md`). A downgrade never
  destroys newer data, unless the user explicitly chooses "Reset saved data" in the older version.
- A future version must keep each payload within the 64 KiB cap: the lazy gate can't see the version of an oversized
  payload, so an older app would overwrite it.
- Safari may evict script-writable storage for sites not visited in 7 days when used in a normal tab. Installed PWAs are
  exempt. Recents can disappear for occasional Safari-tab users. Accepted and documented in the UI help text.
- Moving to IndexedDB later means a one-off migration reading these keys. It's contained in one adapter, so it's moderately easy to reverse.
