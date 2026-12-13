---
name: readme-docs-review
description: docs/readme f61facb + 5cb82ef README review (PASS WITH NOTES); scanner-claim Low closed at 5cb82ef; wiki link handled off-branch; JPEG strip method
metadata:
  type: project
---

docs/readme at f61facb (2026-12-12): PASS WITH NOTES, no High/Critical.

- Screenshot docs/images/chronograph-desktop-dark.jpg: viewport-only (no browser chrome/URL), EXIF = ColorSpace + PixelX/YDimension only, APP13 = empty IPTC + its MD5, no trailing data after EOI. exiftool is not installed; `sips -g all` plus a Python JPEG segment walk was enough.
- Outside asset-test roots (src/assets/sounds, src/assets/backgrounds, public/icons) and not imported by src, so not in dist/.
- Low (CLOSED 5cb82ef): README said CI runs gitleaks and osv-scanner; no workflow on main does (plan task D5 gitleaks never landed, no .gitleaks.toml). trivy runs `--scanners vuln,secret,misconfig`, which covers both roles. Fix the README or land D5.
- Low: README links the GitHub wiki, but the wiki has no pages (has_wiki true, .wiki.git not found, /wiki 302s to repo). Drop the link or disable the wiki / restrict editing to collaborators. At 5cb82ef the main session took this off-branch (populate wiki, recommend collaborator-only editing); not yet confirmed done.
- 5cb82ef delta (README only): npm audit ci.yml:56, semgrep team-gates.yml:51/87, trivy vuln,secret,misconfig team-gates.yml:116, zizmor team-gates.yml:47. PASS WITH NOTES.
- Verified true: 7 sounds, 7 photos (CC0 + US-Gov PD), MAX_RECENTS 10, Node 26, React 19 / TS 6 / Vite 8, keyboard table matches arch doc section 2.3 (simplified "letter or digit" vs any printable char).

**Why:** future docs edits should not reintroduce scanner claims CI does not back.
**How to apply:** when docs name scanners, grep .github/workflows for each one. See [[scanner-quirks]].
