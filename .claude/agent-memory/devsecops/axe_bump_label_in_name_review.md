---
name: axe-bump-label-in-name-review
description: fix/axe-label-in-name f1ee1c3 (axe 4.14.1 bump + recents restart label-in-name) PASS; dev-dep bump verification method and pre-existing glob/minimatch osv hits
metadata:
  type: project
---

Reviewed 2026-12-12, branch fix/axe-label-in-name at f1ee1c3 vs main cf4efe6: PASS (Info only). Supersedes Dependabot PR 5.

- Lockfile diff: only axe-core and @axe-core/playwright (root + node_modules entries). Integrity matched `npm view <pkg>@<ver> dist.integrity`; both from registry.npmjs.org; no pre/install/postinstall (playwright has `prepare`, which npm does not run for registry tarballs). New `engines: node >=22.12.0` is satisfied by .nvmrc 26.
- `npm audit signatures`: 554 verified signatures, 198 attestations.
- osv-scanner shows 4 Medium (glob 11.1.0, minimatch 10.2.6, dev): pre-existing on main cf4efe6 (checked by scanning `git show cf4efe6:package-lock.json`). Not a finding of any bump branch; owner of a dep-hygiene task is devsecops/D3.
- Method for dev-dep bump reviews: diff lockfile, compare integrity to `npm view`, check `scripts` for install hooks, osv on main's lockfile for baseline, `npx vitest run --coverage --coverage.reportsDirectory=<scratchpad>` to keep the worktree clean.
- Info: .srOnly uses `--border-thin` (1px) as a size token; token-only, but semantic reuse.

Shell guard also refuses read-only commands that name `.team/` or the home team dir (ls/cat/grep). Use the Read tool for those. See [[scanner-quirks]].
