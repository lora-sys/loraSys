# Site quality

## Automated gates

`bun run check` and `bun run build` own snapshot validation, Astro diagnostics, the production build, release output checks, and the rendered SEO/GEO audit. `.github/workflows/verify.yml` runs those checks plus the static rendered-site audit. Browser regressions, reading quality, interaction accessibility, and Lighthouse remain local release checks. Do not restate script steps here; read `package.json`, the scripts, and the workflow when they change.

`test/` holds the Node and Bun suites. `bun run test` runs them; contribution sync tests stay under `validate:sync`. Local browser checks that need a built `dist/` and an external browser/Playwright setup live in `scripts/test-site-regressions.mjs`, `scripts/test-reading-quality.mjs`, and `scripts/audit-lighthouse.mjs`; keep them pointed at a local build, never the deployed site.

## What automation cannot judge

- A passing Lighthouse threshold is a measurement at one commit, not proof that physical-device performance is good everywhere. Read the recorded scores and metrics before changing a performance-sensitive page.
- Passing headless suites does not establish physical-device, Safari, Firefox, or screen-reader compatibility. Verify manually when design changes.
- Browser screenshots require visual review and passing assertions.
- Site controls follow the page locale. Project names, technology names, code, and original article bodies remain in their original language. A mirrored route is not a translation.
- Third-party services that load only after consent or interaction are never silently enabled for tests.
- Review 3D still frames at 1440×900 and 390×844 in day and night modes. Check that characters read first, the CRT reads second, side light shapes the face and clothes, and contact shadows sit under feet and on the desk. The home entry must show the wooden desk and characters together in one layered scene, and its scroll sequence must be reviewed at 1440×900 and 390×844 in day and night from start, middle, end, and round-trip captures: foreground and midground separate cleanly, the mask covers the screen opening with no gaps, and the next section reads normally. Avoid an isolated cutout on a plain background. Use final-version captures as evidence. Keep the asset list and `/room` exception in [DESIGN.md](../DESIGN.md).
