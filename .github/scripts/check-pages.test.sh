#!/usr/bin/env bash
# Tests for .github/scripts/check-pages.sh (D7b). Run from the repository root:
#   bash .github/scripts/check-pages.test.sh
#
# No network. A stub `curl`, first on PATH, serves a fixture site written at run time under a temp directory: for each
# URL a .head file (status line and headers, CRLF) and a .body file. A URL with no fixture fails like an unreachable
# host (curl exit 6). The stub also refuses any option check-pages.sh doesn't use (so -L, --location or a config file
# would be caught) and logs every request; each case checks that log.
#
# Every case runs the script under `env -i` with its own EXPECT_*_SHA256 values, computed from the case's own fixture
# unless the case is about the hashes, so each case isolates the assertion it targets. An exit 0 counts only with the
# script's pass line and no FAIL line; an exit 1 only with exactly the FAIL lines the case names (by prefix), so a
# crash or an unrelated failure can't pass as the expected refusal.
#
# The shell that runs check-pages.sh is $CHECK_PAGES_SH (default sh, which is dash on the CI runner).

set -euo pipefail

script="$(cd "$(dirname "$0")" && pwd)/check-pages.sh"
shell_bin="${CHECK_PAGES_SH:-sh}"
# An absolute path, because the restricted-PATH cases at the end have no shell on PATH.
shell_path="$(command -v "$shell_bin")"
failures=0
total=0

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# .example is reserved (RFC 2606) and never resolves, so a request that got past the stub couldn't reach a real site.
host=pages.example
page_url="https://$host/chronograph/"

# --- the stub curl -------------------------------------------------------------------------------------------------
mkdir -p "$work/stub"
cat >"$work/stub/curl" <<'STUB'
#!/bin/sh
# Fixture-serving curl stub for check-pages.test.sh. Env: STUB_SITE (fixture directory), STUB_LOG (request log).
out='' head='' fmt='' proto='' url=''
while [ "$#" -gt 0 ]; do
  case "$1" in
    -q | -s) shift ;;
    --proto) proto="$2"; shift 2 ;;
    --connect-timeout | --max-time | --retry | --retry-delay) shift 2 ;;
    -o) out="$2"; shift 2 ;;
    -D) head="$2"; shift 2 ;;
    -w) fmt="$2"; shift 2 ;;
    -*) echo "UNEXPECTED option $1" >>"$STUB_LOG"; exit 2 ;;
    *)
      if [ -n "$url" ]; then echo "UNEXPECTED second URL" >>"$STUB_LOG"; exit 2; fi
      url="$1"; shift ;;
  esac
done
if [ -z "$out" ] || [ -z "$head" ] || [ "$fmt" != '%{http_code}\n%{content_type}\n' ]; then
  echo "UNEXPECTED -o, -D or -w" >>"$STUB_LOG"
  exit 2
fi
echo "$proto $url" >>"$STUB_LOG"
case "$proto $url" in
  "=https https://"* | "=http http://"*) ;;
  *) exit 1 ;; # curl refuses a URL outside --proto
esac
key="$(printf '%s' "$url" | tr -c 'A-Za-z0-9' '_')"
if [ ! -f "$STUB_SITE/$key.head" ]; then
  exit 6
fi
cp "$STUB_SITE/$key.head" "$head"
if [ -f "$STUB_SITE/$key.body" ]; then cp "$STUB_SITE/$key.body" "$out"; else : >"$out"; fi
code="$(sed -n '1s/^HTTP\/[0-9.]* \([0-9][0-9][0-9]\).*/\1/p' "$head")"
ctype="$(tr -d '\r' <"$head" | sed -n 's/^[Cc]ontent-[Tt]ype:[[:space:]]*//p' | tail -n 1)"
printf '%s\n%s\n' "$code" "$ctype"
STUB
chmod +x "$work/stub/curl"

# --- fixtures ------------------------------------------------------------------------------------------------------
# Must stay the same mapping as `key` in the stub: if they differ, every fixture looks like an unreachable host.
key_of() { printf '%s' "$1" | tr -c 'A-Za-z0-9' '_'; }

# serve <site> <url> <status line> <content-type or -> [<extra header line>]; the body is read from stdin.
serve() {
  local site="$1" url="$2" status="$3" ctype="$4" extra="${5-}" key
  key="$(key_of "$url")"
  {
    printf '%s\r\n' "$status"
    if [ "$ctype" != - ]; then printf 'content-type: %s\r\n' "$ctype"; fi
    if [ -n "$extra" ]; then printf '%s\r\n' "$extra"; fi
    printf 'cache-control: max-age=600\r\naccess-control-allow-origin: *\r\n\r\n'
  } >"$site/$key.head"
  cat >"$site/$key.body"
}

# body_path <site> <url>: the fixture body file for a URL.
body_path() { printf '%s/%s.body' "$1" "$(key_of "$2")"; }

csp='<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; script-src &#39;self&#39;; style-src &#39;self&#39;">'
referrer='<meta name="referrer" content="no-referrer" />'

# index_html [<extra head markup>] [<CSP markup>]: the good index.html, optionally with more markup in head.
index_html() {
  cat <<EOF
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    $referrer
    ${2-$csp}
    <link rel="icon" type="image/svg+xml" href="/chronograph/icons/icon.svg" />
    <script type="module" crossorigin src="/chronograph/assets/index-a1.js"></script>
    <link rel="stylesheet" crossorigin href="/chronograph/assets/index-b2.css">
    <link rel="manifest" href="/chronograph/manifest.webmanifest">${1-}
  </head>
  <body><div id="root"></div></body>
</html>
EOF
}

# good_site <site>: a site that passes every assertion.
good_site() {
  local site="$1" u="$page_url"
  mkdir -p "$site"
  index_html | serve "$site" "$u" "HTTP/2 200" "text/html; charset=utf-8"
  printf '%s\n' '{"name":"Chronograph","id":"/chronograph/","start_url":"/chronograph/","scope":"/chronograph/","icons":[{"src":"icons/icon-192.png","sizes":"192x192","type":"image/png"}]}' \
    | serve "$site" "${u}manifest.webmanifest" "HTTP/2 200" "application/manifest+json; charset=utf-8"
  printf '%s\n' 'self.workbox.precacheAndRoute([{url:"index.html",revision:"1"},{url:"assets/index-a1.js",revision:null},{url:"assets/index-b2.css",revision:null},{url:"assets/bg-c3.webp",revision:null},{url:"icons/icon-192.png",revision:"1"}]);' \
    | serve "$site" "${u}sw.js" "HTTP/2 200" "application/javascript; charset=utf-8"
  : | serve "$site" "http://$host/chronograph/" "HTTP/1.1 301 Moved Permanently" - "location: $u"
  # Placeholder bodies: (g) checks an asset's status and type only, except that it searches the .css for .woff2.
  echo 'export{};' | serve "$site" "https://$host/chronograph/assets/index-a1.js" "HTTP/2 200" "application/javascript; charset=utf-8"
  echo 'body{margin:0}' | serve "$site" "https://$host/chronograph/assets/index-b2.css" "HTTP/2 200" "text/css; charset=utf-8"
  echo 'RIFF' | serve "$site" "https://$host/chronograph/assets/bg-c3.webp" "HTTP/2 200" "image/webp"
  echo '<svg xmlns="http://www.w3.org/2000/svg"/>' | serve "$site" "https://$host/chronograph/icons/icon.svg" "HTTP/2 200" "image/svg+xml"
  echo 'PNG' | serve "$site" "https://$host/chronograph/icons/icon-192.png" "HTTP/2 200" "image/png"
}

sha() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum <"$1"; else shasum -a 256 <"$1"; fi | sed 's/ .*//'
}

# --- the runner ----------------------------------------------------------------------------------------------------
# run_case <description> <site> <want exit> <want FAIL prefixes, one per line, or empty> [--path <dir>]
#          [--no-requests] [--not-requested <url>] [--env NAME=value ...] [-- <args>]
# Default arguments: "$page_url". Default env: the three hashes of the site's own index, sw.js and manifest.
run_case() {
  local what="$1" site="$2" want="$3" want_fails="$4"
  shift 4
  local path="$work/stub:$PATH" no_requests=no not_requested="" args=("$page_url") envs=() got=0 out log problems=""
  local h_index h_sw h_manifest
  h_index="$(sha "$(body_path "$site" "$page_url")" 2>/dev/null || true)"
  h_sw="$(sha "$(body_path "$site" "${page_url}sw.js")" 2>/dev/null || true)"
  h_manifest="$(sha "$(body_path "$site" "${page_url}manifest.webmanifest")" 2>/dev/null || true)"
  envs=(EXPECT_INDEX_SHA256="$h_index" EXPECT_SW_SHA256="$h_sw" EXPECT_MANIFEST_SHA256="$h_manifest")
  # --env appends: env(1) takes the last value of a repeated name, so a case's own hash replaces the default above.
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --path) path="$2"; shift 2 ;;
      --no-requests) no_requests=yes; shift ;;
      --not-requested) not_requested="$2"; shift 2 ;;
      --env) envs+=("$2"); shift 2 ;;
      --) shift; args=("$@"); break ;;
      *) echo "bad run_case option $1"; exit 2 ;;
    esac
  done
  total=$((total + 1))
  log="$work/requests.log"
  : >"$log"
  # ${args[@]+...}: macOS ships bash 3.2, where set -u rejects an empty array (the "none" argument case).
  out="$(env -i PATH="$path" STUB_SITE="$site" STUB_LOG="$log" "${envs[@]}" \
    "$shell_path" "$script" ${args[@]+"${args[@]}"} 2>&1)" || got=$?

  local fails want_count got_count
  fails="$(printf '%s\n' "$out" | grep '^FAIL: ' || true)"
  if [ "$got" -ne "$want" ]; then problems+=" exit $got (want $want);"; fi
  if [ "$want" -eq 0 ]; then
    [ -z "$fails" ] || problems+=" FAIL lines present;"
    [ "$(printf '%s\n' "$out" | tail -n 1)" = "check-pages: all assertions passed" ] || problems+=" no pass line;"
  else
    [[ "$out" != *"check-pages: all assertions passed"* ]] || problems+=" pass line present;"
    want_count="$(printf '%s' "$want_fails" | grep -c . || true)"
    got_count="$(printf '%s' "$fails" | grep -c . || true)"
    [ "$want_count" = "$got_count" ] || problems+=" $got_count FAIL lines (want $want_count);"
    while IFS= read -r prefix; do
      [ -n "$prefix" ] || continue
      printf '%s\n' "$fails" | grep -Fq -- "FAIL: $prefix" || problems+=" missing 'FAIL: $prefix';"
    done <<<"$want_fails"
  fi
  if grep -q UNEXPECTED "$log"; then problems+=" stub saw: $(grep UNEXPECTED "$log" | head -n 1);"; fi
  if [ "$no_requests" = yes ] && [ -s "$log" ]; then problems+=" requests were made;"; fi
  if [ -n "$not_requested" ] && grep -Fq " $not_requested" "$log"; then problems+=" requested $not_requested;"; fi

  if [ -z "$problems" ]; then
    echo "ok   $what (exit $got)"
  else
    echo "FAIL $what:$problems"
    printf '%s\n' "$out" | sed 's/^/       | /'
    failures=$((failures + 1))
  fi
}

# new_site <name>: a fresh copy of the good site; prints its directory.
new_site() {
  local site="$work/sites/$1"
  good_site "$site"
  printf '%s' "$site"
}

# --- cases ---------------------------------------------------------------------------------------------------------
site="$(new_site good)"
run_case "good site" "$site" 0 ""

# Argument forms. Each must exit 1 before any request.
arg_case() { run_case "argument: $1" "$site" 1 "$2" --no-requests -- "${@:3}"; }
arg_case "none" "usage:"
arg_case "two" "usage:" "$page_url" "$page_url"
arg_case "http://" "page_url must start with https://" "http://$host/chronograph/"
arg_case "no trailing slash" "page_url must start with https://" "https://$host/chronograph"
arg_case "query string" "page_url has characters" "https://$host/chronograph/?a=/"
arg_case "fragment" "page_url has characters" "https://$host/chronograph/#/"
arg_case "user info" "page_url has characters" "https://user@$host/chronograph/"
arg_case "space" "page_url has characters" "https://$host/chrono graph/"
arg_case "newline" "page_url has characters" $'https://pages.example/chronograph/\n::warning::x/'
arg_case "empty host" "page_url host" "https:///chronograph/"
arg_case "host starting with a hyphen" "page_url host" "https://-pages.example/chronograph/"
arg_case "host starting with a dot" "page_url host" "https://.pages.example/chronograph/"
arg_case "host with a port" "page_url host" "https://$host:8443/chronograph/"
arg_case "dot-dot segment" "page_url path" "https://$host/chronograph/../x/"
arg_case "dot segment" "page_url path" "https://$host/./chronograph/"
arg_case "empty segment" "page_url path" "https://$host//chronograph/"
# No (g) woff2 in the list: with nothing fetched, no source lists a font, which passes as "none shipped".
run_case "argument: root base / is a valid form (fails only on the fixture's content)" "$site" 1 \
  "(a)"$'\n'"(b)"$'\n'"(c)"$'\n'"(d)"$'\n'"(e)"$'\n'"(f)"$'\n'"(g) js"$'\n'"(g) css"$'\n'"(g) webp"$'\n'"(g) svg"$'\n'"(g) png"$'\n'"(h) index.html"$'\n'"(h) sw.js"$'\n'"(h) manifest" \
  -- "https://$host/"

# Expected hashes: required, 64 lower-case hex digits, checked before any request.
good_hash="$(sha "$(body_path "$site" "$page_url")")"
upper_hash="$(printf '%s' "$good_hash" | tr 'a-f' 'A-F')"
run_case "hash: EXPECT_INDEX_SHA256 missing" "$site" 1 "EXPECT_INDEX_SHA256 must be" --no-requests \
  --env EXPECT_INDEX_SHA256=
run_case "hash: EXPECT_SW_SHA256 upper-case" "$site" 1 "EXPECT_SW_SHA256 must be" --no-requests \
  --env "EXPECT_SW_SHA256=$upper_hash"
run_case "hash: EXPECT_MANIFEST_SHA256 63 digits" "$site" 1 "EXPECT_MANIFEST_SHA256 must be" --no-requests \
  --env "EXPECT_MANIFEST_SHA256=${good_hash:1}"
run_case "hash: EXPECT_INDEX_SHA256 65 digits" "$site" 1 "EXPECT_INDEX_SHA256 must be" --no-requests \
  --env "EXPECT_INDEX_SHA256=${good_hash}0"

# Hash mismatch: the live file differs from the build by one byte; only (h) for that file fails.
for pair in "index.html:$page_url" "sw.js:${page_url}sw.js" "manifest.webmanifest:${page_url}manifest.webmanifest"; do
  name="${pair%%:*}"
  url="${pair#*:}"
  s="$(new_site "mismatch-$name")"
  built="$(sha "$(body_path "$s" "$url")")"
  # A trailing space is harmless in HTML, JavaScript and JSON, so no other assertion can notice the change.
  printf ' ' >>"$(body_path "$s" "$url")"
  var=EXPECT_INDEX_SHA256
  case "$name" in sw.js) var=EXPECT_SW_SHA256 ;; manifest.webmanifest) var=EXPECT_MANIFEST_SHA256 ;; esac
  run_case "hash mismatch: live $name differs from the build" "$s" 1 "(h) $name" --env "$var=$built"
done

# A CSP meta inside a comment: browsers ignore it, so the index has no CSP; any comment fails (b).
s="$(new_site csp-comment-only)"
index_html "" "<!-- $csp -->" | serve "$s" "$page_url" "HTTP/2 200" "text/html; charset=utf-8"
run_case "CSP meta only inside a comment" "$s" 1 "(b) index must hold no HTML comment"

# check-pages.sh counts metas as text, commented or not. Above, the hidden one is the only one, so the count passes and
# the comment rule alone catches it; here there are two, so both (b) lines fail.
s="$(new_site csp-comment-extra)"
index_html $'\n    <!-- <meta http-equiv="Content-Security-Policy" content="default-src *"> -->' \
  | serve "$s" "$page_url" "HTTP/2 200" "text/html; charset=utf-8"
run_case "real CSP meta plus a weaker one inside a comment" "$s" 1 \
  "(b) index must hold no HTML comment"$'\n'"(b) index must hold exactly one"

# An abrupt comment `<!-->` closes at once, so the meta after it is live: the comment and the second referrer fail.
s="$(new_site abrupt-comment)"
index_html $'\n    <!--><meta name="referrer" content="unsafe-url"><!-- -->' \
  | serve "$s" "$page_url" "HTTP/2 200" "text/html; charset=utf-8"
run_case "abrupt comment <!--> before a weaker referrer" "$s" 1 \
  "(b) index must hold no HTML comment"$'\n'"(c)"

s="$(new_site csp-duplicate)"
index_html $'\n    '"$csp" | serve "$s" "$page_url" "HTTP/2 200" "text/html; charset=utf-8"
run_case "duplicate CSP meta" "$s" 1 "(b) index must hold exactly one"

s="$(new_site csp-unsafe)"
index_html "" '<meta http-equiv="content-security-policy" content="script-src &#39;self&#39; &#39;unsafe-inline&#39;">' \
  | serve "$s" "$page_url" "HTTP/2 200" "text/html; charset=utf-8"
run_case "CSP meta with unsafe-inline" "$s" 1 "(b) the CSP meta must not contain unsafe-"

s="$(new_site csp-entity)"
index_html "" '<meta http-equiv="Content-Security-Policy" content="script-src &#39;&#117;nsafe-eval&#39;">' \
  | serve "$s" "$page_url" "HTTP/2 200" "text/html; charset=utf-8"
run_case "CSP meta hiding unsafe- behind a character reference" "$s" 1 "(b) the CSP meta must not contain unsafe-"

s="$(new_site referrer-weaker-after)"
index_html $'\n    <meta name="referrer" content="unsafe-url">' | serve "$s" "$page_url" "HTTP/2 200" "text/html; charset=utf-8"
run_case "weaker referrer meta after the real one" "$s" 1 "(c)"

s="$(new_site referrer-weaker-unquoted)"
index_html $'\n    <META NAME=referrer CONTENT=origin>' | serve "$s" "$page_url" "HTTP/2 200" "text/html; charset=utf-8"
run_case "weaker referrer meta after the real one, upper-case and unquoted" "$s" 1 "(c)"

# Redirects are never followed: a 3xx fails its assertion and its target is never requested.
# An empty index also loses the svg, which only index.html lists; the .js and .css are still found in the precache list.
s="$(new_site redirect-index)"
: | serve "$s" "$page_url" "HTTP/2 301" "text/html; charset=utf-8" "location: https://elsewhere.example/chronograph/"
run_case "index answers 301 (not followed)" "$s" 1 \
  "(a)"$'\n'"(b)"$'\n'"(c)"$'\n'"(g) svg" --not-requested "https://elsewhere.example/chronograph/"

# The webp is listed only in the precache list, so an empty sw.js loses it too.
s="$(new_site redirect-sw)"
: | serve "$s" "${page_url}sw.js" "HTTP/2 302" "application/javascript" "location: https://$host/chronograph/other-sw.js"
run_case "sw.js answers 302 (not followed)" "$s" 1 \
  "(e)"$'\n'"(g) webp" --not-requested "https://$host/chronograph/other-sw.js"

s="$(new_site redirect-asset)"
: | serve "$s" "https://$host/chronograph/assets/index-b2.css" "HTTP/2 301" "text/css" \
  "location: https://$host/chronograph/assets/x.css"
run_case "an asset answers 301 (not followed)" "$s" 1 "(g) css" \
  --not-requested "https://$host/chronograph/assets/x.css"

s="$(new_site http-302)"
: | serve "$s" "http://$host/chronograph/" "HTTP/1.1 302 Found" - "location: $page_url"
run_case "http:// answers 302, not 301" "$s" 1 "(f)"

s="$(new_site http-elsewhere)"
: | serve "$s" "http://$host/chronograph/" "HTTP/1.1 301 Moved Permanently" - "location: https://elsewhere.example/chronograph/"
run_case "http:// answers 301 to another host" "$s" 1 "(f)" --not-requested "https://elsewhere.example/chronograph/"

s="$(new_site http-served)"
index_html | serve "$s" "http://$host/chronograph/" "HTTP/1.1 200 OK" "text/html; charset=utf-8"
run_case "http:// serves the page instead of redirecting" "$s" 1 "(f)"

# woff2: a .css that references .woff2 needs a woff2 candidate; with one listed, it is fetched and typed.
s="$(new_site woff2-missing)"
echo '@font-face{font-family:F;src:url(../fonts/f-d4.woff2) format("woff2")}' \
  | serve "$s" "https://$host/chronograph/assets/index-b2.css" "HTTP/2 200" "text/css; charset=utf-8"
run_case "woff2: .css references .woff2, none listed" "$s" 1 "(g) woff2: the shipped .css references .woff2"

s="$(new_site woff2-listed)"
echo '@font-face{font-family:F;src:url(../fonts/f-d4.woff2) format("woff2")}' \
  | serve "$s" "https://$host/chronograph/assets/index-b2.css" "HTTP/2 200" "text/css; charset=utf-8"
printf '%s\n' 'self.workbox.precacheAndRoute([{url:"assets/index-a1.js",revision:null},{url:"assets/index-b2.css",revision:null},{url:"assets/bg-c3.webp",revision:null},{url:"fonts/f-d4.woff2",revision:null}]);' \
  | serve "$s" "${page_url}sw.js" "HTTP/2 200" "application/javascript; charset=utf-8"
echo 'wOF2' | serve "$s" "https://$host/chronograph/fonts/f-d4.woff2" "HTTP/2 200" "font/woff2"
run_case "woff2: .css references .woff2, listed and served as font/woff2" "$s" 0 ""

s="$(new_site woff2-wrong-type)"
printf '%s\n' 'self.workbox.precacheAndRoute([{url:"assets/bg-c3.webp",revision:null},{url:"fonts/f-d4.woff2",revision:null}]);' \
  | serve "$s" "${page_url}sw.js" "HTTP/2 200" "application/javascript; charset=utf-8"
echo 'wOF2' | serve "$s" "https://$host/chronograph/fonts/f-d4.woff2" "HTTP/2 200" "application/octet-stream"
run_case "woff2: listed but served as application/octet-stream" "$s" 1 "(g) woff2: a shipped"

# Other assertions, one each.
s="$(new_site index-type)"
index_html | serve "$s" "$page_url" "HTTP/2 200" "text/html"
run_case "index without charset" "$s" 1 "(a)"

s="$(new_site manifest-scope)"
printf '%s\n' '{"id":"/chronograph/","start_url":"/chronograph/","scope":"/","icons":[{"src":"icons/icon-192.png"}]}' \
  | serve "$s" "${page_url}manifest.webmanifest" "HTTP/2 200" "application/manifest+json"
run_case "manifest scope / instead of the base" "$s" 1 "(d)"

s="$(new_site unreachable-asset)"
rm "$s/$(key_of "https://$host/chronograph/icons/icon-192.png").head"
run_case "png unreachable (curl fails)" "$s" 1 "(g) png"

# Nothing fetched reaches the output, so fetched text can't start a workflow command.
s="$(new_site injection)"
index_html $'\n    <title>\n::error::injected\n</title>' | serve "$s" "$page_url" "HTTP/2 200" "text/html; charset=utf-8"
total=$((total + 1))
inj_out="$(env -i PATH="$work/stub:$PATH" STUB_SITE="$s" STUB_LOG="$work/requests.log" \
  EXPECT_INDEX_SHA256="$(sha "$(body_path "$s" "$page_url")")" \
  EXPECT_SW_SHA256="$(sha "$(body_path "$s" "${page_url}sw.js")")" \
  EXPECT_MANIFEST_SHA256="$(sha "$(body_path "$s" "${page_url}manifest.webmanifest")")" \
  "$shell_path" "$script" "$page_url" 2>&1)" || true
if [[ "$inj_out" == *injected* ]]; then
  echo "FAIL output echoes fetched content"
  failures=$((failures + 1))
else
  echo "ok   output echoes no fetched content"
fi

# Missing tools: a PATH with only the tools the script needs, minus one. Exit 1 before any request.
tools="$work/tools"
mkdir -p "$tools"
# rm and cp aren't in check-pages.sh's own list of required tools: its exit trap uses rm and the stub uses cp.
for t in jq grep sed tr tail mktemp rm cp sha256sum shasum; do
  if p="$(command -v "$t")"; then ln -s "$p" "$tools/$t"; fi
done
ln -s "$work/stub/curl" "$tools/curl"
run_case "tools: all present (restricted PATH)" "$site" 0 "" --path "$tools"
for t in curl jq mktemp; do
  mkdir -p "$work/no-$t"
  for f in "$tools"/*; do [ "$(basename "$f")" = "$t" ] || ln -s "$(readlink "$f")" "$work/no-$t/"; done
  run_case "tools: $t missing" "$site" 1 "required tool missing: $t" --no-requests --path "$work/no-$t"
done
mkdir -p "$work/no-sha"
for f in "$tools"/*; do
  case "$(basename "$f")" in sha256sum | shasum) ;; *) ln -s "$(readlink "$f")" "$work/no-sha/" ;; esac
done
run_case "tools: sha256sum and shasum missing" "$site" 1 "required tool missing: sha256sum or shasum" \
  --no-requests --path "$work/no-sha"

if [ "$failures" -ne 0 ]; then
  echo "check-pages tests ($shell_bin): $failures of $total failed"
  exit 1
fi
echo "check-pages tests ($shell_bin): all $total passed"
