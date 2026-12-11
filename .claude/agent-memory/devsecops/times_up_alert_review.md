---
name: times-up-alert-review
description: F18 TimesUpAlert review (6865854 then 935ff6a, 2026-12-11, PASS WITH NOTES); onClose reopen added; unmount residual to check when App mounts it
metadata:
  type: project
---

F18 TimesUpAlert (head 6865854) was reviewed 2026-12-11: PASS WITH NOTES. The Esc path is sound: onCancel calls stop() even when the browser makes cancel non-cancelable (close-watcher rule), and the timer's onRingStop runs alarm.silence(). The label goes through toDisplayLabel and is rendered as JSX text. endedAtMs is bounded by the storage guard (an int in 0..8.64e15, so the Date is always valid). Focus restore checks `instanceof HTMLElement && isConnected`.

Fixed at 935ff6a (re-reviewed 2026-12-11): onClose reopens with showModal() when timer.getSnapshot() is still ringing. It reads live state, so the close after Stop/+1 min does not reopen. There is no self-loop because showModal fires no close event. After unmount, dialogRef is null, so `?.` makes it a no-op.

Open Low (owner: ux-frontend):
- No effect cleanup on unmount. When the App wiring task mounts the alert, it must be unconditional at the root, never behind a route or condition.

**Why:** alarm reliability is an availability asset (design section 8, goal 2). There is no ASVS L1 ID for it.
**How to apply:** when you review the App/composition task that mounts TimesUpAlert, check the mount is unconditional and whether onClose was added. Related: [[timer-controller-review]]
