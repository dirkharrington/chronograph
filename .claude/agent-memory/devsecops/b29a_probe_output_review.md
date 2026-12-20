---
name: b29a-probe-output-review
description: ci/b29a-probe-output aad24df PASS WITH NOTES (v1 `##[` Low), closed at 51a472c PASS (2026-12-15); probe harness for workflow-command sanitisers
metadata:
  type: project
---

ci/b29a-probe-output aad24df vs 325dc3e, independent review 2026-12-15: **PASS WITH NOTES**. Fix for the B29a Low ([[b29a-webkit-tls-review]]).

Verified: every stdout write in .github/scripts/webkit-tls-probe.mjs goes through `line()` (only `process.stdout.write` is at :35); exit paths unchanged (process.exit(1) on bad env, process.exitCode otherwise); diff only touches comments and the detail() print. Scratch harness (extract line/detail with sed, feed `::error::`, `\r`, `\t`, U+2028, `\n`, 300 chars, null, toString object): all lines start `webkit-tls-probe: `, ASCII only, max 226 chars. Team scan clean.

Low (devsecops, ASVS 7.3.1 nearest): the new comment at :30-33 says no line can be a workflow command, but the runner's v1 `##[cmd]data` parser matches anywhere in the line (see [[scanner-quirks]]), and `##[` is printable ASCII so detail() passes it. Impact nil (error text comes from Playwright/Node in a PR-controlled job, contents: read, no secrets). Fix: in detail() also replace `#` (or `##[`) with `?`, and correct the comment.

Info: an exception thrown inside `finally` (browser.close) becomes an unhandled rejection printed by Node to stderr without the prefix (pre-existing).

**How to apply:** when re-reviewing the fix, test `##[add-mask]x` and `a##[error]b` in the harness; check any other .github/scripts output for the same `##[` gap.

**51a472c re-review (2026-12-15): PASS.** detail() regex `[^\x20-\x22\x24-\x7e]` drops `#`; no `#` in any fixed line() text; browser.close() in finally now caught, printed via line()/detail(), sets exitCode before the final `process.exitCode = exitCode`. Harness: `##[add-mask]x`, `a ##[error]b`, NUL, fullwidth U+FF03, `\r`/U+2028 prefixes all print with no `#` and no line starting `::`. Scan clean on 51a472c. Low and Info closed.
