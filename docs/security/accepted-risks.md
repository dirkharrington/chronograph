# Accepted risks

Every GHSA ID on this page must also be in `osv-scanner.toml`, and the reverse, and each entry's `ignoreUntil` must
fall on the Expires date of that advisory's row, at most 180 days after the day the step runs; the osv-scanner step in
`.github/workflows/team-gates.yml` fails otherwise. Expires is `-` for a risk no scanner ignores.

| Date | Item | Decision | Owner | Revisit | Expires |
|---|---|---|---|---|---|
| 2026-12-11 | T16: the shared `<user>.github.io` origin (Q15). | Accepted by the user. Every Pages site on the account is the user's own code. | architect | Before adding another Pages site to the account, or before choosing a custom domain. | - |

## Closed

- 2026-12-20: the four `glob` and `minimatch` advisories accepted on 2026-12-11 are fixed. An npm override gives
  `workbox-build` a patched `glob` (ADR 0001), so `osv-scanner.toml` ignores nothing.
