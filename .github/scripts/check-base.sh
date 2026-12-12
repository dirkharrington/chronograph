#!/usr/bin/env bash
# D7 pre-build base guard (docs/architecture/chronograph.md 6.1 and section 11; ADR 0005; contract 1.9.1; T16).
#
# Base `/` is allowed only on a dedicated origin (a custom domain set on Chronograph's own repository). It is never
# allowed for the account's user site, the `<owner>.github.io` repository: that origin also serves every project site
# of the account under `/<repo>/`, and a service worker scoped to `/` would control those paths and answer their
# navigations with Chronograph's index.html. resolveBase (config/base.ts) can't see the host and check-dist.mjs (D2)
# sees only dist/, so this runs in the deploy job before the build.
#
# Reads environment variables only (no arguments, no files, no network):
#   CHRONOGRAPH_BASE         the base the build will use; unset or empty means the default /chronograph/
#   GITHUB_REPOSITORY        owner/name, set by the Actions runner
#   GITHUB_REPOSITORY_OWNER  owner, set by the Actions runner
#
# Exit 1 when CHRONOGRAPH_BASE is exactly `/` and the repository name equals `${GITHUB_REPOSITORY_OWNER}.github.io`,
# compared lower-cased (GitHub names are case-insensitive). With base `/` it also exits 1 when either GitHub variable
# is missing or malformed, because then the repository can't be shown not to be the user site (fail closed).
# Exit 0 otherwise. Any other base is left to resolveBase, which validates it at build time.
#
# Output lines are fixed text: no environment value is echoed, so none can start a workflow command.
# Tests: .github/scripts/check-base.test.sh (run in ci.yml).

set -euo pipefail

base="${CHRONOGRAPH_BASE-}"
repository="${GITHUB_REPOSITORY-}"
owner="${GITHUB_REPOSITORY_OWNER-}"

if [ "$base" != "/" ]; then
  echo "check-base: base is not exactly /, so no origin check is needed."
  exit 0
fi

# GitHub owner names: letters, digits and hyphens. Repository names: letters, digits, '.', '_' and '-'.
owner_re='^[A-Za-z0-9-]+$'
name_re='^[A-Za-z0-9._-]+$'
name="${repository#*/}"
if ! [[ "$owner" =~ $owner_re ]] || [[ "$repository" != */* ]] || ! [[ "$name" =~ $name_re ]]; then
  echo "::error title=check-base::CHRONOGRAPH_BASE is / but GITHUB_REPOSITORY or GITHUB_REPOSITORY_OWNER is missing or malformed, so the user-site rule can't be checked (design 6.1)."
  exit 1
fi

# tr, not ${var,,}: macOS ships bash 3.2. The C locale keeps the mapping ASCII-only.
lower() { printf '%s' "$1" | LC_ALL=C tr '[:upper:]' '[:lower:]'; }

# Lower-case into variables first: a command substitution inside `[ ]` doesn't trip set -e, so a missing or failing
# tr would compare empty strings and fail open. Both inputs passed the regexes above, so an empty result is a failure.
lower_name="" lower_owner=""
if ! lower_name="$(lower "$name")" || ! lower_owner="$(lower "$owner")" \
  || [ -z "$lower_name" ] || [ -z "$lower_owner" ]; then
  echo "::error title=check-base::CHRONOGRAPH_BASE is / but the repository name couldn't be lower-cased (tr failed), so the user-site rule can't be checked (design 6.1)."
  exit 1
fi

if [ "$lower_name" = "$lower_owner.github.io" ]; then
  echo "::error title=check-base::CHRONOGRAPH_BASE is / on the account's user site (<owner>.github.io). Its service worker would take over every other Pages site of the account. Use /<repo>/ or a custom domain on this repository (design 6.1, contract 1.9.1)."
  exit 1
fi

echo "check-base: base / on a repository that is not the account's user site."
exit 0
