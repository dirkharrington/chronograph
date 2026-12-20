---
name: b23-sticky-settings-header-review
description: B23 04c177b sticky Settings header PASS; CSS-only + e2e spec review method (token grep, e2e import-ban probe via --stdin)
metadata:
  type: project
---

B23 (feat/b23-sticky-settings-header, 04c177b, reviewed 2026-12-13): PASS, no findings. Only SettingsDialog.module.css (sticky .header, --z-content, --color-surface, scroll-padding-top via --settings-header-h) and new e2e/settings-header.spec.ts. TSX untouched, so focus trap/Esc/return unchanged; spec asserts focus returns to the Settings button.

**Why:** CSS-only change with no url()/@import cannot affect CSP; the risk surface is the e2e spec bypassing the CSP guard fixture.

**How to apply:** for CSS + e2e branches: grep CSS for `url\(|@import|http`, check each var exists in src/theme/tokens.css, then prove the e2e ban hits the new path with `printf "import { test } from '@playwright/test';..." | npx eslint --stdin --stdin-filename e2e/<new>.spec.ts` (type-only `import type { Page }` is allowed). The verdict JSON in .team/verdicts/ is written by the hook from the final Verdict/Branch lines, not by devsecops. See [[csp-guard-reporter-review]], [[scanner-quirks]].
