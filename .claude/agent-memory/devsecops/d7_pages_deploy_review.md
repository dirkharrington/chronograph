---
name: d7-pages-deploy-review
description: D7 pages.yml review (9bdc671, 7de3989, 2026-12-11) PASS WITH NOTES; check-base tr fail-open closed, setting order for github-pages env, coverage after trigger move
metadata:
  type: project
---

D7 review, head 9bdc671 on worktree-agent-ad753e7ac5243f3c4 (2026-12-11): PASS WITH NOTES.

- Verified sound: `$/` reusable-workflow syntax is in GitHub docs (see [[scanner-quirks]]); permissions are `{}` at the top, `contents: read` on ci, gates and build, and `pages`/`id-token` only on deploy; called workflows are capped by the caller; no `secrets: inherit`; no `${{ }}` in `run`; upload-pages-artifact v5.0.0 (fc324d35) and deploy-pages v5.0.1 (368f8252) SHAs match `git ls-remote`; the deploy-pages README minimum is exactly pages+id-token; `cancel-in-progress: false` on pages-deploy; the called groups ci-/team-gates-<ref> don't collide.
- **Re-review 7de3989 (2026-12-11):** the Low is CLOSED. Lower-casing now happens in variable assignments, and an empty result fails closed. Probes with tr missing, tr returning nothing, and tr exiting non-zero all exit 1 with the guard's error; 18/18 tests pass. Concurrency is now `pages-${{ github.ref }}` for the workflow plus job-level `pages-deploy` on deploy (both cancel false). GitHub docs say "at most one running job or workflow in a concurrency group at any time", so two deploys can't run in parallel. Default `queue: single` replaces a pending deploy, but a pending main deploy can't exist because main runs are serialized per ref. Branch dispatches no longer queue behind main. PR #1 (d7-pages-deploy) at 7de3989: ci run 48920393269 green, including the shellcheck and yq steps on their first GitHub run; team-gates green.
- **Was Low (owner devsecops):** check-base.sh runs `lower` (tr) inside a `[ ]` test, where `set -e` doesn't fire. With tr missing, base `/` on `Me/me.github.io` prints the pass line and exits 0 (probed with a PATH that holds only bash). Fix: assign to variables first, and add a test case with a PATH that holds only bash.
- Info: the literal pages-deploy group is shared by workflow_dispatch on any branch, so a branch dispatch can replace a pending main run. Intermediate main commits can skip CI on main (pending-run replacement). No `schedule` scan existed before or after. D3 Dependabot isn't on main yet, although the ci.yml comment says it is.
- Order the user must follow: set Pages source to "GitHub Actions" BEFORE the first push of pages.yml to main. A job that names a missing environment creates it with no branch policy. Then confirm with `gh api repos/OWNER/REPO/environments/github-pages` (custom_branch_policies true) and `.../deployment-branch-policies` (only `main`).
- The environment rule binds only jobs that name the environment. Write access means deploy rights (a modified workflow on a branch). Keep collaborators to the owner. A ruleset on main is recommended but not required by the design.
- osv: 4 dev Mediums (glob, minimatch), user-accepted in docs/security/accepted-risks.md. Lockfile unchanged.
