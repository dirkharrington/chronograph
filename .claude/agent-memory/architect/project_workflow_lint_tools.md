---
name: workflow-lint-tools
description: Don't name actionlint in workflow task checks; reusable workflows use `uses: $/...` (zizmor self-repository), which actionlint 1.7.12 can't parse
metadata:
  type: project
---

Workflow checks in design section 11 use zizmor `--offline` (team-gates.yml), shellcheck and the yq permission-shape
step (ci.yml). actionlint is run nowhere: 1.7.12 doesn't support the `$/` self-repository `uses:` syntax (issues
#711, #732, #760), and pages.yml calls ci.yml and team-gates.yml with `uses: $/.github/workflows/<file>` because zizmor
flags `./` as `self-repository`. Removed from the D7 and D1 checks on 2026-12-11.

**Why:** a check that names a tool nobody runs gets marked done without proof (same failure as [[followups-may-not-land]]).
**How to apply:** when writing a CI/workflow task check, name only zizmor, shellcheck, yq or a test that ci.yml runs;
recheck actionlint's `$/` support before naming it again.
