---
name: b29b-https-preview-review
description: B29b eb4a7d9 (resolveE2eTls, preview.https, TLS-only WebKit project) PASS WITH NOTES; dist byte-identity method; B29a-first merge order
metadata:
  type: project
---

B29b (feat/b29b-https-preview, eb4a7d9 vs 32db9b7, reviewed 2026-12-15): PASS WITH NOTES. Matches design 10.1.

- Independent dist check: `git archive <sha> | tar -x` into scratchpad, symlink main checkout's node_modules, openssl throwaway localhost cert, `npx vite build --outDir` three times (none, TLS pair, CHRONOGRAPH_BASE=/other/ control); sorted `shasum -a 256` lists. 26 files identical with TLS; control differs. No browsers needed.
- Fail closed verified: one var set aborts `vite build` with the names-only message. Missing absolute file gives ENOENT with the path in the message (Info: paths under RUNNER_TEMP, not secret).
- Note (Info, availability only): main's e2e-cross-browser.yml at that time ran `--project=desktop-firefox --project=desktop-webkit` with no TLS env; after B29b, desktop-webkit doesn't exist without TLS, so that non-blocking job fails, including Firefox, until B29a (ci/b29a-webkit-tls) lands. Merge B29a first or together.

**Why:** the design runs B29a and B29b in parallel, but only B29a's workflow split makes B29b's project gate work in CI.
**How to apply:** for B29c and later config-gated Playwright projects, check every workflow's `--project=` list against the gated project set. See [[scanner-quirks]].
