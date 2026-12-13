# Accepted risks

Every GHSA ID on this page must also be in `osv-scanner.toml`, and the reverse, and each entry's `ignoreUntil` must
fall on the Expires date of that advisory's row, at most 180 days after the day the step runs; the osv-scanner step in
`.github/workflows/team-gates.yml` fails otherwise. Expires is `-` for a risk no scanner ignores.

| Date | Item | Decision | Owner | Revisit | Expires |
|---|---|---|---|---|---|
| 2026-12-11 | Four moderate advisories in `glob` 11.1.0 and `minimatch` 10.2.6, pulled in by `workbox-build` 7.4.1 through `vite-plugin-pwa` 2.0.0: GHSA-3g3m-2fjr-6pw4, GHSA-c6wh-w8c3-cv3g, GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 (ASVS 14.2.1). | Accepted by the user. The packages run only at build time, on glob patterns and paths the project sets, so no attacker input reaches them and none of their code ships. `npm audit --omit=dev` reports 0. npm's suggested fix, a downgrade of vite-plugin-pwa to 1.1.0, is rejected. The four IDs are ignored by the osv-scanner step in `team-gates.yml` (D5) only through `osv-scanner.toml`, each with a reason and `ignoreUntil` 2027-03-13; the step checks that the file names exactly the GHSA IDs on this page. | devsecops | When `workbox-build` releases a version that updates `glob`, and by 2027-03-13 at the latest: the osv-scanner step fails from that date until this row and `osv-scanner.toml` are re-dated or the advisories are fixed. | 2027-03-13 |
| 2026-12-11 | T16: the shared `<user>.github.io` origin (Q15). | Accepted by the user. Every Pages site on the account is the user's own code. | architect | Before adding another Pages site to the account, or before choosing a custom domain. | - |
