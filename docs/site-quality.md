# Site quality

## Automated gates

`bun run check` and `bun run build` own snapshot validation, Astro diagnostics, the production build, release output checks, and the rendered SEO/GEO audit. `.github/workflows/verify.yml` runs those checks plus the static rendered-site audit. Browser regressions, reading quality, interaction accessibility, and Lighthouse remain local release checks. Do not restate script steps here; read the scripts and workflow when they change.

## What automation cannot judge

- A passing Lighthouse threshold is a measurement at one commit, not proof that physical-device performance is good everywhere. Read the recorded scores and metrics before changing a performance-sensitive page.
- Passing headless suites does not establish physical-device, Safari, Firefox, or screen-reader compatibility. Verify manually when design changes.
- Browser screenshots require visual review and passing assertions.
- Site controls follow the page locale. Project names, technology names, code, and original article bodies remain in their original language. A mirrored route is not a translation.
- Third-party services that load only after consent or interaction are never silently enabled for tests.
