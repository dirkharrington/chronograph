#!/usr/bin/env bash
# Tests for .github/scripts/check-base.sh (D7). Run from the repository root:
#   bash .github/scripts/check-base.test.sh
#
# Each case runs the guard under `env -i`, so nothing leaks in from the caller (on a runner, GITHUB_REPOSITORY and
# GITHUB_REPOSITORY_OWNER are always set). The first four are the D7 acceptance cases from design section 11; the rest
# cover case folding, empty values and the fail-closed paths.

set -euo pipefail

script="$(dirname "$0")/check-base.sh"
failures=0
total=0

# expect <exit code> <description> [NAME=value ...]
# An exit 1 counts only with the guard's own error annotation, and an exit 0 only with its own pass line, so a crash
# (set -e, a missing tool) can't pass as a refusal.
expect() {
  local want="$1" what="$2" got=0 out marker
  shift 2
  total=$((total + 1))
  out="$(env -i PATH="$PATH" "$@" bash "$script" 2>&1)" || got=$?
  if [ "$want" -eq 1 ]; then marker='::error title=check-base::'; else marker='check-base: base '; fi
  if [ "$got" -eq "$want" ] && [[ "$out" == "$marker"* ]]; then
    echo "ok   $what (exit $got)"
  else
    echo "FAIL $what: want exit $want, got $got"
    failures=$((failures + 1))
  fi
}

# D7 acceptance cases (design section 11).
expect 1 "base / on the user site" \
  GITHUB_REPOSITORY_OWNER=Me CHRONOGRAPH_BASE=/ GITHUB_REPOSITORY=Me/me.github.io
expect 0 "base / on a project repository" \
  GITHUB_REPOSITORY_OWNER=Me CHRONOGRAPH_BASE=/ GITHUB_REPOSITORY=Me/chronograph
expect 0 "base unset on the user site" \
  GITHUB_REPOSITORY_OWNER=Me GITHUB_REPOSITORY=Me/me.github.io
expect 0 "base /chronograph/ on the user site" \
  GITHUB_REPOSITORY_OWNER=Me CHRONOGRAPH_BASE=/chronograph/ GITHUB_REPOSITORY=Me/me.github.io

# Case folding and near misses.
expect 1 "base / on the user site, mixed case on both sides" \
  GITHUB_REPOSITORY_OWNER=mE CHRONOGRAPH_BASE=/ GITHUB_REPOSITORY=mE/ME.GitHub.IO
expect 0 "base / on a repository that only starts with the user-site name" \
  GITHUB_REPOSITORY_OWNER=Me CHRONOGRAPH_BASE=/ GITHUB_REPOSITORY=Me/me.github.io-old
expect 0 "base / on another owner's user-site name" \
  GITHUB_REPOSITORY_OWNER=Me CHRONOGRAPH_BASE=/ GITHUB_REPOSITORY=Me/other.github.io
expect 0 "base empty (the default) on the user site" \
  GITHUB_REPOSITORY_OWNER=Me CHRONOGRAPH_BASE= GITHUB_REPOSITORY=Me/me.github.io
expect 0 "base // is not exactly / (resolveBase rejects it at build time)" \
  GITHUB_REPOSITORY_OWNER=Me CHRONOGRAPH_BASE=// GITHUB_REPOSITORY=Me/me.github.io

# Fail closed with base / when the repository can't be identified.
expect 1 "base /, GITHUB_REPOSITORY_OWNER unset" \
  CHRONOGRAPH_BASE=/ GITHUB_REPOSITORY=Me/chronograph
expect 1 "base /, GITHUB_REPOSITORY unset" \
  GITHUB_REPOSITORY_OWNER=Me CHRONOGRAPH_BASE=/
expect 1 "base /, GITHUB_REPOSITORY without a slash" \
  GITHUB_REPOSITORY_OWNER=Me CHRONOGRAPH_BASE=/ GITHUB_REPOSITORY=me.github.io
expect 1 "base /, empty repository name" \
  GITHUB_REPOSITORY_OWNER=Me CHRONOGRAPH_BASE=/ GITHUB_REPOSITORY=Me/
expect 1 "base /, repository name with a slash" \
  GITHUB_REPOSITORY_OWNER=Me CHRONOGRAPH_BASE=/ GITHUB_REPOSITORY=Me/x/me.github.io
expect 1 "base /, owner with a character GitHub doesn't allow" \
  GITHUB_REPOSITORY_OWNER='Me*' CHRONOGRAPH_BASE=/ GITHUB_REPOSITORY='Me*/chronograph'

# Fail closed without tr: only bash itself is reachable (absolute path, PATH points nowhere). Both the user site and
# a project repository must be refused with the guard's own error, never the pass line.
bash_bin="$(command -v bash)"
for repo in Me/me.github.io Me/chronograph; do
  total=$((total + 1))
  got=0
  out="$(env -i PATH=/nonexistent GITHUB_REPOSITORY_OWNER=Me CHRONOGRAPH_BASE=/ GITHUB_REPOSITORY="$repo" \
    "$bash_bin" "$script" 2>&1)" || got=$?
  # The error is matched anywhere, not only at the start as in expect(): bash's own "tr: command not found" comes first.
  if [ "$got" -eq 1 ] && [[ "$out" == *'::error title=check-base::'* ]] && [[ "$out" != *'check-base: base '* ]]; then
    echo "ok   base / with no tr on PATH, $repo (exit $got)"
  else
    echo "FAIL base / with no tr on PATH, $repo: want exit 1 and no pass line, got $got"
    failures=$((failures + 1))
  fi
done

# The guard echoes no environment value: a hostile value must not reach the output.
total=$((total + 1))
# The newline matters: echoed, it would put `::warning::` at the start of a line, where the runner reads commands.
output="$(env -i PATH="$PATH" GITHUB_REPOSITORY_OWNER=Me CHRONOGRAPH_BASE=/ \
  GITHUB_REPOSITORY=$'Me/x\n::warning::injected' bash "$script" 2>&1)" || true
if [[ "$output" == *injected* ]]; then
  echo "FAIL output echoes an environment value"
  failures=$((failures + 1))
else
  echo "ok   output echoes no environment value"
fi

if [ "$failures" -ne 0 ]; then
  echo "check-base tests: $failures of $total failed"
  exit 1
fi
echo "check-base tests: all $total passed"
