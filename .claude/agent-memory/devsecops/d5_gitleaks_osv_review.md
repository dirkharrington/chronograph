---
name: d5-gitleaks-osv-review
description: D5 gitleaks/osv-scanner gates + pages.yml live-byte (h) check; 9a7b52b PASS WITH NOTES, 0e5eee6 PASS WITH NOTES (both Lows closed); probes and residuals
metadata:
  type: project
---

Branch ci/d5-gitleaks-osv-live-bytes. 9a7b52b (2026-12-13) PASS WITH NOTES; delta re-review 0e5eee6 (2026-12-13) PASS WITH NOTES.

Verified by probe at 9a7b52b:
- Release pins: gitleaks 8.30.1 linux_x64 tar 551f6fc8..., osv-scanner 2.7.1 linux_amd64 fb7dab19...; match release checksums AND `gh api .../releases/tags/<v> --jq .assets[].digest`. Releases are NOT immutable, so the sha pin is the only integrity control. Tampered download fails at `sha256sum --check --strict`.
- gitleaks 8.30.1 loads `<source>/.gitleaksignore` even with `--gitleaks-ignore-path` elsewhere; the root `[ -e .gitleaksignore ]` guard is load-bearing.
- osv 2.7.1: past ignoreUntil -> exit 1; unknown key -> exit 127; warns ignoreUntil deprecated for effectiveUntil.

0e5eee6 closed both Lows:
- osv drift check (extract run: block via awk, run `python3 -I drift.py <toml> <md>`): toml-only 2099 -> mismatch + bound, exit 1; both 2099 -> bound, exit 1; 180 d pass / 181 d fail; naive datetime and date-only fail; Expires `-` or header renamed fail; extra row with other Expires fails. Info: a negative offset (e.g. `T23:00-12:00`) lets ignoreUntil run ~1.5 d past the Expires date (date compared in the entry's own offset).
- D2 check-dist.mjs now throws on any `<!--` the tokenizer reaches; 6 runtime self-test cases (78 total pass). Probes on a copy of real dist: body/head/pre-doctype/post-html/`<!-->` all FAIL. Info residual: `<!--` inside an attribute value or `<title>` RCDATA passes D2 but check-pages.sh (raw grep) would fail post-deploy; fix is a raw `html.includes('<!--')` check in D2.
- Real `npm run build` passes D2 (8 rules). Merges cleanly into main 1b1da61 (`git merge-tree --write-tree`, no file overlap).

**How to apply:** at the next osv bump migrate ignoreUntil to effectiveUntil in both toml and the Python key set. See [[d7-pages-deploy-review]], [[d2-build-output-gate-review]], [[scanner-quirks]].

<!-- merged from agent-a01641404316f8920 -->
description: D5 gitleaks/osv-scanner gates + pages.yml live-byte (h) check review (9a7b52b, 2026-12-13) PASS WITH NOTES; probes and open Lows
Branch ci/d5-gitleaks-osv-live-bytes, head 9a7b52b (2026-12-13): PASS WITH NOTES, first independent review.
Verified by probe:
- Release pins: gitleaks 8.30.1 linux_x64 tar 551f6fc8..., osv-scanner 2.7.1 linux_amd64 fb7dab19...; both match the release checksums file AND `gh api .../releases/tags/<v> --jq .assets[].digest`. Releases are NOT immutable (`.immutable` false), so the sha pin is the only integrity control.
- Tampered download (stub curl on PATH, extracted run: block, RUNNER_TEMP set): both steps exit 1 at `sha256sum --check --strict`, nothing extracted or chmod'ed.
- gitleaks 8.30.1 loads `<source>/.gitleaksignore` even when `--gitleaks-ignore-path` points elsewhere (probe: canary exit 0 with it). Subdir .gitleaksignore is NOT loaded. So the step's root `[ -e .gitleaksignore ]` guard is load-bearing; keep it.
- Canary without `--ignore-gitleaks-allow` exits 0, with it exactly `github-pat canary.txt:1`. `gitleaks git` uses --all (275 commits scanned = non-merge commits on all refs).
- osv 2.7.1: past ignoreUntil -> exit 1; unknown key in IgnoredVulns -> exit 127 (fail closed); warns ignoreUntil is deprecated for effectiveUntil.
- Drift check (Python heredoc): ID drift either way, missing entry, PackageOverrides, date-only, blank reason all exit 1.
Open (raised 2026-12-13):
- **Low (devsecops):** drift check accepts ignoreUntil 2099-01-01 (no upper bound, no cross-check with the accepted-risks.md date). ASVS 14.2.1.
- **Low (devsecops):** check-dist.mjs (D2) ACCEPTS `<!-- -->` in index.html (tokenizer skips it; probe passed). check-pages.sh :14/:156-158 and its comment claim D2 refuses comments. Vite keeps HTML comments, so a future comment deploys and then verify goes red post-deploy. Fix in D2. ASVS 14.1.1.
- Info: github-pages artifact retention is 1 day (upload-pages-artifact default), so manual (h) checks after a day need the build log hashes. CDN staleness could flake (h) (fails closed).
**How to apply:** on re-review, re-run the 2099 and D2-comment probes; at the next osv bump migrate to effectiveUntil in both toml and Python key set. See [[d7-pages-deploy-review]], [[scanner-quirks]].
