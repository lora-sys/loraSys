# Site quality

## Automated gates

`bun run check`, `bun run build`, `.github/workflows/verify.yml`, `scripts/audit-release.mjs`, and `scripts/audit-lighthouse.mjs` own snapshot validation, Astro diagnostics, the production build, browser regressions, accessibility, link and language audits, and the performance/CLS/TBT thresholds. Do not restate their steps here; read the scripts and workflow when they change.

Locally, run `bun run build`, then `bun run quality:install` once and `bun run quality:audit`. The install reuses the versions pinned in `scripts/quality-tools.mjs`; audit evidence stays in a temporary directory outside Git.

## What automation cannot judge

- A passing Lighthouse threshold is a measurement at one commit, not proof that physical-device performance is good everywhere. Read the recorded scores and metrics before changing a performance-sensitive page.
- Passing headless suites does not establish physical-device, Safari, Firefox, or screen-reader compatibility. Verify manually when design changes.
- Browser screenshots require visual review in addition to passing assertions.
- Site controls follow the page locale. Project names, technology names, code, and original article bodies keep their own language; a mirrored route is not a translation.
- Third-party services that load only after consent or interaction are never silently enabled for tests.
