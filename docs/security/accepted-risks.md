# Accepted risks

| Date | Item | Decision | Owner | Revisit |
|---|---|---|---|---|
| 2026-12-11 | Four moderate advisories in `glob` 11.1.0 and `minimatch` 10.2.6, pulled in by `workbox-build` 7.4.1 through `vite-plugin-pwa` 2.0.0: GHSA-3g3m-2fjr-6pw4, GHSA-c6wh-w8c3-cv3g, GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 (ASVS 14.2.1). | Accepted by the user. The packages run only at build time, on glob patterns and paths the project sets, so no attacker input reaches them and none of their code ships. `npm audit --omit=dev` reports 0. npm's suggested fix, a downgrade of vite-plugin-pwa to 1.1.0, is rejected. | devsecops | When `workbox-build` releases a version that updates `glob`. |
| 2026-12-11 | T16: the shared `<user>.github.io` origin (Q15). | Accepted by the user. Every Pages site on the account is the user's own code. | architect | Before adding another Pages site to the account, or before choosing a custom domain. |
