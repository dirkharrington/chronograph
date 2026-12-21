#!/usr/bin/env bash
# B29a: the per-run e2e CA for WebKit over https in the cross-browser job (docs/architecture/chronograph.md 10.1,
# threat T21, section 11 row B29a).
#
# WebKit applies the shipped CSP's upgrade-insecure-requests to http://localhost, so its offline specs run against
# `vite preview` over https. This makes, in "$RUNNER_TEMP/e2e-tls/" (outside the workspace, never in an upload path),
# with openssl only:
#   ca.crt          a CA valid 1 day: basicConstraints critical CA:TRUE pathlen:0, keyUsage critical keyCertSign,
#                   nameConstraints critical, permitted DNS:localhost and IP:127.0.0.1 only. Its key is deleted as
#                   soon as the leaf is signed, so nothing else can ever be signed by it.
#   localhost.crt   the leaf for DNS:localhost and IP:127.0.0.1, serverAuth, valid 1 day, signed by the CA
#   localhost.key   its key (mode 600)
#   untrusted.crt   a self-signed localhost leaf that nothing trusts: the probe's negative control
#   untrusted.key   its key (mode 600)
# and trusts ca.crt in the system store (update-ca-certificates) of the WebKit job's container (Microsoft's Playwright
# image). The container and its runner are ephemeral, so the trust ends with the job; the name constraints keep it to
# localhost while the job runs.
#
# Consumers (e2e-cross-browser.yml): CHRONOGRAPH_E2E_TLS_CERT=localhost.crt and CHRONOGRAPH_E2E_TLS_KEY=localhost.key
# for webkit-tls-probe.mjs and the WebKit step, NODE_EXTRA_CA_CERTS=ca.crt for the WebKit step only.
#
# Never prints a key: the log shows certificate fields, verify results and file names only. No `set -x`.
# Needs RUNNER_TEMP (absolute, outside GITHUB_WORKSPACE), openssl, update-ca-certificates, and root (the Playwright
# container runs as root and has no sudo) or sudo (a GitHub-hosted Ubuntu runner).

set -euo pipefail
# Set before any key is written, so no key is ever readable by another user, not even briefly.
umask 077

fail() {
  echo "e2e-tls: FAIL $1" >&2
  exit 1
}

temp="${RUNNER_TEMP-}"
case "$temp" in
  /*) ;;
  *) fail "RUNNER_TEMP must be an absolute path" ;;
esac
workspace="${GITHUB_WORKSPACE-}"
if [ -n "$workspace" ]; then
  case "$temp/" in
    "$workspace"/*) fail "RUNNER_TEMP must be outside GITHUB_WORKSPACE" ;;
  esac
fi

dir="$temp/e2e-tls"
# mkdir without -p fails if the folder exists: every run starts from nothing.
mkdir -m 700 "$dir"
cd "$dir"

cat > ca.cnf <<'EOF'
[req]
prompt = no
distinguished_name = dn
x509_extensions = v3_ca
[dn]
CN = Chronograph e2e CA (CI only, localhost only)
[v3_ca]
basicConstraints = critical,CA:TRUE,pathlen:0
keyUsage = critical,keyCertSign
nameConstraints = critical,permitted;DNS:localhost,permitted;IP:127.0.0.1/255.255.255.255
subjectKeyIdentifier = hash
EOF

cat > leaf.cnf <<'EOF'
[req]
prompt = no
distinguished_name = dn
[dn]
CN = localhost
[v3_leaf]
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature
extendedKeyUsage = serverAuth
subjectAltName = DNS:localhost,IP:127.0.0.1
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid:always
EOF

cat > untrusted.cnf <<'EOF'
[req]
prompt = no
distinguished_name = dn
x509_extensions = v3_untrusted
[dn]
CN = localhost
[v3_untrusted]
basicConstraints = critical,CA:FALSE
extendedKeyUsage = serverAuth
subjectAltName = DNS:localhost,IP:127.0.0.1
EOF

newkey() {
  openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out "$1" 2>/dev/null
}

serial() {
  echo "0x$(openssl rand -hex 16)"
}

# The CA.
newkey ca.key
openssl req -new -x509 -config ca.cnf -key ca.key -days 1 -sha256 -set_serial "$(serial)" -out ca.crt

# The leaf, signed by the CA.
newkey localhost.key
openssl req -new -config leaf.cnf -key localhost.key -out localhost.csr
openssl x509 -req -in localhost.csr -CA ca.crt -CAkey ca.key -days 1 -sha256 -set_serial "$(serial)" \
  -extfile leaf.cnf -extensions v3_leaf -out localhost.crt 2>/dev/null

# The CA key goes as soon as the leaf is signed (T21).
rm -f ca.key localhost.csr
[ ! -e ca.key ] || fail "the CA key still exists"
echo "e2e-tls: CA key deleted after signing the leaf (ca.key exists: no)"

# The probe's negative control: self-signed, so no store trusts it.
newkey untrusted.key
openssl req -new -x509 -config untrusted.cnf -key untrusted.key -days 1 -sha256 -set_serial "$(serial)" \
  -out untrusted.crt
rm -f ca.cnf leaf.cnf untrusted.cnf

# Evidence (B29a check 2). Certificate fields only.
echo "e2e-tls: CA certificate"
openssl x509 -in ca.crt -noout -subject -enddate -ext basicConstraints,keyUsage,nameConstraints
echo "e2e-tls: leaf certificate"
openssl x509 -in localhost.crt -noout -subject -issuer -enddate -ext subjectAltName,extendedKeyUsage
for cert in ca.crt localhost.crt untrusted.crt; do
  # -checkend N exits 0 when the certificate is still valid N seconds from now: valid at all, and gone within a day
  # (plus a minute of clock slack).
  openssl x509 -in "$cert" -noout -checkend 0 >/dev/null || fail "$cert is not valid now"
  if openssl x509 -in "$cert" -noout -checkend 86460 >/dev/null; then
    fail "$cert is valid for more than 1 day"
  fi
done
echo "e2e-tls: ca.crt, localhost.crt and untrusted.crt each expire within 1 day"

openssl verify -CAfile ca.crt -purpose sslserver -verify_hostname localhost localhost.crt
if openssl verify -CAfile ca.crt untrusted.crt >/dev/null 2>&1; then
  fail "untrusted.crt verifies against the e2e CA"
fi
echo "e2e-tls: untrusted.crt does not verify against the e2e CA (expected)"

for key in localhost.key untrusted.key; do
  [ -z "$(find "$key" ! -perm 600)" ] || fail "$key is not mode 600"
done
echo "e2e-tls: localhost.key and untrusted.key are mode 600"

# Runs a command as root: directly when the script already is root, through sudo otherwise.
as_root() {
  if [ "$(id -u)" -eq 0 ]; then
    "$@"
  else
    sudo "$@"
  fi
}

# Trust the CA in the system store for the rest of this (ephemeral) job.
# install -m, not cp: the umask above left ca.crt at mode 600, and a root-owned copy of that would be unreadable to a
# job that runs as another user.
as_root install -m 0644 ca.crt /usr/local/share/ca-certificates/chronograph-e2e-ca.crt
as_root update-ca-certificates
openssl verify -CAfile /etc/ssl/certs/ca-certificates.crt -purpose sslserver -verify_hostname localhost localhost.crt
if openssl verify -CAfile /etc/ssl/certs/ca-certificates.crt untrusted.crt >/dev/null 2>&1; then
  fail "untrusted.crt verifies against the system store"
fi
echo "e2e-tls: the system store trusts localhost.crt and not untrusted.crt"
ls -l "$dir"
