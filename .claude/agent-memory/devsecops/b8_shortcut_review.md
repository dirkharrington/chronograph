---
name: b8-shortcut-review
description: B8 Alt+Shift+digit shortcut review (181dfb7 vs eeae5f9) PASS WITH NOTES; UA regex check, cast judgement, repo-local git user.email set by builder
metadata:
  type: project
---

B8 (feat/b8-shortcut, 181dfb7, reviewed 2026-12-14): PASS WITH NOTES. Scanners clean (gitleaks 6 commits, semgrep 0, osv 0 after 4 accepted, trivy 0, zizmor 0); contracts/docs diff empty.

- `altDigitsTaken` = `/\b(?:X11|Linux|CrOS)\b/` on userAgent: linear regex, in-memory only, no storage or network.
- `resolveShortcut` Alt row: isComposing and modal checked first, repeat ignored, `event.code` only, Shift-or-altDigits gate. No isTrusted check (pre-existing; only same-origin script can dispatch, Info).
- KeyboardShortcuts.tsx: string literals in JSX, no HTML sink.
- RecentsGrid `restartKeyShortcuts(...) as string` cast: null only for index outside 0..9, which visibleCards caps at 10; React drops a null attribute anyway, so fail-soft (Info; `?? undefined` would be type-honest but adds a branch).
- Process note: builder ran `git config user.email <gmail>` in the shared .git/config (affects every worktree and the main session) because a hook blocked `-c user.email`. Matches the user's commit-email rule, but an agent changed persistent repo config to get around a hook. Only that key changed (extensions.worktreeconfig predates, config.worktree dated 2026-12-12). Raised Info; user to keep or unset.

**How to apply:** for future keyboard-shortcut branches, reuse this checklist. If a builder again edits .git/config, propose a bash-guard rule in team_hooks.py rather than another note. See [[scanner-quirks]], [[b23-sticky-settings-header-review]].
