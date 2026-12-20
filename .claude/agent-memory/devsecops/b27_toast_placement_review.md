---
name: b27-toast-placement-review
description: B27 toast placement (fix/b27-toast-placement 0530b1e) PASS WITH NOTES; phone pointer-events pass-through review method
metadata:
  type: project
---

B27 (0530b1e vs f7fe40f, reviewed 2026-12-15): CSS-only in Toasts.module.css phone media query (bottom inset + env(safe-area-inset-bottom), `.toast` pointer-events none, `.actions` auto) plus e2e/toast-placement.spec.ts. PASS WITH NOTES, all scanners exit 0.

**Why:** the pass-through is the only security-relevant part: a child with pointer-events auto inside a none parent still receives clicks, so Reload/Dismiss (44 px via --target-min) keep working; role="status" region and TSX unchanged.

**How to apply:** for pointer-events changes, check which children re-enable `auto` and whether any e2e clicks them on the affected project. Info notes left: no e2e clicks the update toast's Reload/Dismiss on phone (timer.spec.ts Dismiss is the missed-note); index.html viewport lacks viewport-fit=cover, so env(safe-area-inset-bottom) resolves to 0 (fails safe); the persistent update toast (idle only, z-toast 40 above z-sheet 10) visually overlays the bottom of the Recents sheet on phones. Probe the e2e import ban with an EXISTING spec path (e2e/timer.spec.ts); a new path fails with "not found by the project service". See [[scanner-quirks]], [[b23-sticky-settings-header-review]].
