---
name: negative-checks-positive-control
description: When a task check asserts something did NOT happen (no SW, no request, no violation), prescribe a positive control proving it could have
metadata:
  type: feedback
---

Any "X never happens" check I put in a task row needs a positive control in the same test showing X was possible
there. On 2026-12-11 devsecops raised a Medium on F21: I had prescribed `page.setContent` as the framer, which makes the
top an opaque about:blank, so the frame wasn't a secure context, `navigator.serviceWorker` was undefined, and "no SW
request / no worker" passed with the frame guard removed. Fixed with a same-origin host page
(`page.route(`${baseURL}__host.html`)`) and `isSecureContext` / `'serviceWorker' in navigator` asserted in the frame.
The same review found that test listeners can be silenced (page `stopImmediatePropagation`) and that dropped reports
must count as failures.

**Why:** a vacuous negative check looks like evidence for an ASVS control (here T8 / 14.4.7) while proving nothing.
**How to apply:** for each negative assertion, name the precondition that makes it meaningful and require it in
the check. Make the test setup match the realistic attacker (on GitHub Pages, a same-origin sibling project). Make
guards fail closed (a missing report is a miss). Note: callers say "PLAN.md F21 row", but task rows live in design
section 11; root PLAN.md has none. Related: [[followups-may-not-land]].
