#!/bin/sh
# D7b live check of the deployed site (docs/architecture/chronograph.md 6.1, 6.2, 8.1 and section 11; ADR 0005;
# T8, T9, T13, T16). Run by the verify job in pages.yml after every deploy on main, and by hand:
#   sh .github/scripts/check-pages.sh https://dirkharrington.github.io/chronograph/
#
# Usage: check-pages.sh <page_url>. The argument must be https://<host>/<path>/ (safe characters only, ending in /);
# anything else exits 1 at once. The base is the argument's path (/chronograph/ today).
#
# Assertions, one fixed-text `ok: ...` or `FAIL: ...` line each:
#   (a) <page_url> answers 200 with content-type text/html; charset=utf-8
#   (b) that HTML has exactly one Content-Security-Policy meta, with non-empty content, no `unsafe-` and no character
#       reference other than &#39; (so `unsafe-` can't hide behind an entity). The exact policy is D2's job, run on the
#       same bytes before upload.
#   (c) it has exactly one referrer meta, and its content is no-referrer
#   (d) <page_url>manifest.webmanifest answers 200 application/manifest+json, parses as JSON (jq), and its id,
#       start_url and scope each equal the base
#   (e) <page_url>sw.js answers 200 with a JavaScript content type
#   (f) http://<host><base> answers 301 with location exactly <page_url>
#   (g) one shipped .js, .css, .woff2, .webp, .svg and .png each answers 200 with its type. Paths come from index.html
#       (root-absolute, must start with the base), the manifest icons and the precache list in sw.js (both relative to
#       the base). No font ships yet, so woff2 passes as "none shipped" when no source lists one: the precache glob
#       (vite.config.ts) includes woff2, so a shipped font would be listed. The other five must be found.
# Plus `info:` lines that classify headers 8.1 records (HSTS, nosniff, CORS, Cache-Control) without asserting them.
#
# Network: curl only, to the argument's host only (https, plus http for (f)), never following redirects, no token, no
# .curlrc (-q), timeouts and a few retries on transient errors. Tools: curl, jq, grep, sed, tr, tail, mktemp; if any is
# missing it exits 1 (fail closed).
#
# Output is fixed text: no fetched content and no part of the argument is printed (curl's own errors are silenced), so
# nothing from the network can start a workflow command. Exit 0 only when every assertion passes, else 1.

set -u

failures=0
ok() { printf 'ok: %s\n' "$1"; }
fail() { printf 'FAIL: %s\n' "$1"; failures=$((failures + 1)); }
info() { printf 'info: %s\n' "$1"; }

for tool in curl jq grep sed tr tail mktemp; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    printf 'FAIL: required tool missing: %s\n' "$tool"
    exit 1
  fi
done

if [ "$#" -ne 1 ]; then
  echo "FAIL: usage: check-pages.sh <page_url> (one argument)"
  exit 1
fi

page_url="$1"

# Safe characters only (this also rules out newlines, spaces, quotes, ?, # and @), then the https://host/.../ shape.
case "$page_url" in
  *[!A-Za-z0-9./:_-]*) echo "FAIL: page_url has characters outside A-Z a-z 0-9 . / : _ -"; exit 1 ;;
esac
case "$page_url" in
  https://*/) ;;
  *) echo "FAIL: page_url must start with https:// and end with /"; exit 1 ;;
esac
rest="${page_url#https://}"
host="${rest%%/*}"
base="/${rest#*/}"
case "$host" in
  '' | *[!A-Za-z0-9.-]* | -* | .*) echo "FAIL: page_url host must be letters, digits, dots and hyphens"; exit 1 ;;
esac
case "$base" in
  *//* | */./* | */../*) echo "FAIL: page_url path must not hold empty, . or .. segments"; exit 1 ;;
esac
origin="https://$host"

tmp="$(mktemp -d)" || { echo "FAIL: mktemp failed"; exit 1; }
trap 'rm -rf "$tmp"' EXIT
trap 'exit 1' HUP INT TERM

lower() { LC_ALL=C tr '[:upper:]' '[:lower:]'; }

# fetch <proto> <url> <name>: body in $tmp/<name>.body, headers in $tmp/<name>.head; sets code and ctype
# (content-type lower-cased with blanks removed). code is 000 when curl fails.
fetch() {
  code=000 ctype=""
  : >"$tmp/$3.body"
  : >"$tmp/$3.head"
  if out="$(curl -q -s --proto "$1" --connect-timeout 10 --max-time 30 --retry 2 --retry-delay 3 \
    -o "$tmp/$3.body" -D "$tmp/$3.head" -w '%{http_code}\n%{content_type}\n' "$2" 2>/dev/null)"; then
    code="$(printf '%s\n' "$out" | sed -n 1p)"
    ctype="$(printf '%s\n' "$out" | sed -n 2p | lower | tr -d ' \t\r')"
  fi
}

# Media type without parameters.
media() { printf '%s' "${1%%;*}"; }

# header <name> <file>: the last value of a response header (lower-case name), CR stripped; empty when absent.
header() {
  tr -d '\r' <"$2" | lower | sed -n "s/^$1:[[:space:]]*//p" | tail -n 1
}

# --- (a) index ------------------------------------------------------------------------------------------------------
fetch '=https' "$page_url" index
if [ "$code" = 200 ] && [ "$ctype" = "text/html;charset=utf-8" ]; then
  ok "(a) index answers 200 text/html; charset=utf-8"
else
  fail "(a) index must answer 200 with content-type text/html; charset=utf-8"
fi

# One tag per line: newlines become spaces, then every > ends a line. lc is the lower-cased copy for attribute checks.
tr '\n\r' '  ' <"$tmp/index.body" | tr '>' '\n' >"$tmp/tags"
lower <"$tmp/tags" >"$tmp/tags.lc"

q="'"
# attr <name> <tag>: the value of a quoted attribute in one tag (double or single quotes).
attr() {
  printf '%s\n' "$2" | sed -n \
    -e "s/.*[[:space:]]$1[[:space:]]*=[[:space:]]*\"\\([^\"]*\\)\".*/\\1/p" \
    -e "s/.*[[:space:]]$1[[:space:]]*=[[:space:]]*$q\\([^$q]*\\)$q.*/\\1/p" | sed -n 1p
}

# A meta tag whose <name> attribute equals <value>, quoted or not: "${meta}name${eq}value${end}".
meta="<meta[[:space:]](.*[[:space:]])?"
eq="[[:space:]]*=[[:space:]]*[\"$q]?"
end="([\"${q}[:space:]/]|\$)"

# --- (b) CSP meta ---------------------------------------------------------------------------------------------------
csp_re="${meta}http-equiv${eq}content-security-policy${end}"
csp_count="$(grep -Ec "$csp_re" "$tmp/tags.lc")"
if [ "$csp_count" = 1 ]; then
  csp="$(attr content "$(grep -E "$csp_re" "$tmp/tags.lc")")"
  stripped="$(printf '%s' "$csp" | sed "s/&#39;//g")"
  if [ -z "$csp" ]; then
    fail "(b) the CSP meta content must not be empty"
  else
    case "$stripped" in
      *unsafe-* | *'&'*) fail "(b) the CSP meta must not contain unsafe- or a character reference other than &#39;" ;;
      *) ok "(b) exactly one CSP meta, non-empty, no unsafe-" ;;
    esac
  fi
else
  fail "(b) index must hold exactly one Content-Security-Policy meta"
fi

# --- (c) referrer meta ----------------------------------------------------------------------------------------------
ref_re="${meta}name${eq}referrer${end}"
ref_count="$(grep -Ec "$ref_re" "$tmp/tags.lc")"
if [ "$ref_count" = 1 ] && [ "$(attr content "$(grep -E "$ref_re" "$tmp/tags.lc")")" = "no-referrer" ]; then
  ok "(c) exactly one referrer meta, content no-referrer"
else
  fail "(c) index must hold exactly one referrer meta with content no-referrer"
fi

# --- (d) manifest ---------------------------------------------------------------------------------------------------
fetch '=https' "${page_url}manifest.webmanifest" manifest
manifest_json=no
if [ "$code" = 200 ] && [ "$(media "$ctype")" = "application/manifest+json" ] \
  && jq -e 'type == "object"' "$tmp/manifest.body" >/dev/null 2>&1; then
  manifest_json=yes
fi
if [ "$manifest_json" = yes ] \
  && jq -e --arg b "$base" ".id == \$b and .start_url == \$b and .scope == \$b" "$tmp/manifest.body" \
    >/dev/null 2>&1; then
  ok "(d) manifest answers 200 application/manifest+json; id, start_url and scope equal the base"
else
  fail "(d) manifest must answer 200 application/manifest+json with id, start_url and scope equal to the base"
fi

# --- (e) service worker ---------------------------------------------------------------------------------------------
fetch '=https' "${page_url}sw.js" sw
case "$code $(media "$ctype")" in
  "200 text/javascript" | "200 application/javascript") ok "(e) sw.js answers 200 with a JavaScript content type" ;;
  *) fail "(e) sw.js must answer 200 with text/javascript or application/javascript" ;;
esac

# --- (f) http to https ----------------------------------------------------------------------------------------------
fetch '=http' "http://$host$base" http
location="$(tr -d '\r' <"$tmp/http.head" | sed -n 's/^[Ll][Oo][Cc][Aa][Tt][Ii][Oo][Nn]:[[:space:]]*//p' | tail -n 1)"
if [ "$code" = 301 ] && [ "$location" = "$page_url" ]; then
  ok "(f) http:// answers 301 with location equal to page_url"
else
  fail "(f) http:// must answer 301 with location equal to page_url"
fi

# --- (g) shipped asset types ----------------------------------------------------------------------------------------
# Candidates, one path per line, all root-absolute: index.html src/href values under the base, then manifest icons and
# precache urls (relative, prefixed with the base). Splitting on quotes puts each attribute value or JS string on its
# own line; only lines made of path characters with a known extension are kept.
path_re='^[A-Za-z0-9._/-]+\.(js|css|woff2|webp|svg|png)$'
# under_base: keep only lines that start with the base (a literal prefix, not a regex).
under_base() {
  while IFS= read -r line; do
    case "$line" in "$base"*) printf '%s\n' "$line" ;; esac
  done
}
{
  # shellcheck disable=SC2020 # deliberate: both quote characters become newlines
  tr '"'"$q" '\n\n' <"$tmp/index.body" | grep -E "$path_re" | under_base
  if [ "$manifest_json" = yes ]; then
    jq -r '.icons[]?.src? // empty | strings' "$tmp/manifest.body" 2>/dev/null | grep -E "$path_re" \
      | grep -Ev '^/' | sed "s|^|$base|" || true
  fi
  # shellcheck disable=SC2020 # deliberate: both quote characters become newlines
  tr '"'"$q" '\n\n' <"$tmp/sw.body" | grep -E "$path_re" | grep -Ev '^/' | sed "s|^|$base|" || true
} | grep -Ev '(^|/)\.\.?(/|$)|//' >"$tmp/candidates"

check_type() { # check_type <ext> <expected media type> [<other accepted media type>]
  path="$(grep -E "\\.$1\$" "$tmp/candidates" | sed -n 1p)"
  if [ -z "$path" ]; then
    if [ "$1" = woff2 ]; then
      ok "(g) woff2: none shipped (not in index.html, the manifest or the precache list)"
    else
      fail "(g) $1: no shipped .$1 found in index.html, the manifest or the precache list"
    fi
    return
  fi
  fetch '=https' "$origin$path" "asset-$1"
  got="$(media "$ctype")"
  if [ "$code" = 200 ] && [ -n "$got" ] && { [ "$got" = "$2" ] || [ "$got" = "${3-}" ]; }; then
    ok "(g) $1: a shipped .$1 answers 200 $2${3:+ or $3}"
  else
    fail "(g) $1: a shipped .$1 must answer 200 $2${3:+ or $3}"
  fi
}
check_type js text/javascript application/javascript
check_type css text/css
check_type woff2 font/woff2
check_type webp image/webp
check_type svg image/svg+xml
check_type png image/png

# --- recorded, not asserted (design 8.1) ----------------------------------------------------------------------------
if [ -n "$(header strict-transport-security "$tmp/index.head")" ]; then
  info "strict-transport-security: present"
else
  info "strict-transport-security: absent"
fi
case "$(header x-content-type-options "$tmp/index.head")" in
  nosniff) info "x-content-type-options: nosniff" ;;
  '') info "x-content-type-options: absent" ;;
  *) info "x-content-type-options: present, not nosniff" ;;
esac
case "$(header access-control-allow-origin "$tmp/index.head")" in
  '*') info "access-control-allow-origin: *" ;;
  '') info "access-control-allow-origin: absent" ;;
  *) info "access-control-allow-origin: present, not *" ;;
esac
case "$(header cache-control "$tmp/index.head")" in
  max-age=600) info "cache-control: max-age=600" ;;
  '') info "cache-control: absent" ;;
  *) info "cache-control: present, not max-age=600" ;;
esac

if [ "$failures" -ne 0 ]; then
  printf 'check-pages: %s assertion(s) failed\n' "$failures"
  exit 1
fi
echo "check-pages: all assertions passed"
exit 0
