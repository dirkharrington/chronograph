---
name: bidi-ci-step-review
description: Independent review of the team-gates.yml Trojan Source step (19eb34f); nosemgrep bypass found, probe results, residual gaps
metadata:
  type: project
---

Reviewed 2026-12-11, branch worktree-agent-a605e8504528ee589 @ 19eb34f, PASS WITH NOTES.

Probed by running the step's `run:` block (awk-extracted, `pipx run semgrep==1.189.0` swapped for the local semgrep 1.189.0) in a `git clone --no-checkout` under the scratchpad:
- **Bypass (Medium):** a literal bidi char on a line with `// nosemgrep` passes the gate. `--disable-nosem` closes it (verified). Owner devsecops.
- Holds: a repo `.semgrepignore` with `src/` does NOT filter explicit targets; a >1 MB file is still scanned; NUL-delimited ls-files handles spaces; a newline in a path makes the check fail (fail closed); a committed canary trips the `-e` check.
- Rule languages miss .md .json .css .html .svg (bidi there passes); .yml .sh .py are caught. Low.
- `r/` rule is fetched from the registry unpinned (version pin is semgrep only). Low: vendor the rule YAML into .github/team/.

**Why:** Trojan Source is deliberate evasion by nature, so suppression comments count as a bypass, not noise.
**How to apply:** Before passing any semgrep-based *gate* step, check for `--disable-nosem`. See [[scanner-quirks]].
