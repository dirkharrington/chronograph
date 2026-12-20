# Chronograph

Desktop-first web timer (PWA), also usable on phones. Frontend only: no backend, no accounts, no runtime network calls.
Plan: `PLAN.md`. Design: `docs/architecture/`. Decisions: `docs/adr/`. Contract: `contracts/`.

## Compliance baseline
OWASP ASVS 4.0.3 Level 1. devsecops maps every finding to an ASVS requirement.

Dependabot stays clean. In every review, devsecops lists the open alerts
(`gh api 'repos/{owner}/{repo}/dependabot/alerts?state=open'`) and reports each one the branch doesn't fix as a finding
(ASVS 14.2.1) with its fix and owner. Fix alerts before starting other work. One may stay open only if no safe fix exists
and the user accepts it in `docs/security/accepted-risks.md`.

## Rules
- Coverage is 100% statements, branches, functions and lines. Exclusions are listed in the Vitest config with a reason each.
- Every bundled sound and image is CC0 or public domain and has an entry in `ASSETS.md`; a test enforces it.
- All colours, spacing and type come from theme tokens; light and dark both read well.
- Desktop (1024 px and up) is the primary layout; phones down to 360 px must work with 44 px targets.
