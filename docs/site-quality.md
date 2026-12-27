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
- Studio round-trip: enter the room from the lab entry at the track end and mid-track, then leave with Leave, browser Back and a refresh of `/room`; the return must land on the same track progress with focus on the entry, and a fresh direct visit must land on the home top. Check both locales, a resize while inside, rapid repeated clicks, and reduced motion. The transition must not flash white or replay the room's entrance.
- Mobile reading: on 390×844 at article 45% and 52%, the tucked contents and back-to-top controls must not intersect any text line rectangle; clearing the text column must not come from narrowing or reflowing the body. Check upward-scroll reveal, sliver tap, keyboard focus, an open contents drawer, and reduced motion.
- Mochi: review the rest, hover, tap, triple-tap, lamp-on, idle-sleep and wake states at 1440×900 and 390×844; the cutout layers must align with the approved scene at rest with no visible seam. Confirm the bookshelf Wake Mochi button follows the room state in the same tab.
- Cassette shelf: drag both shelves with mouse and touch, release with velocity, and check the tick highlight, selected pull-out, viewer open/close return to the same tape, Escape focus return, and vertical page scroll.
- Article transitions: open an article from home recent writing, the writing list and related reading, then return with Back; the heading should move without a second header slide, the lightbox should expand from and shrink to the clicked image, and body text must not fade or parallax on scroll.
- bfcache and interruption: navigate away from home, an article, the shelf viewer and `/room`, then use Back and Forward; entry clicks, music toggles, Mochi pats, the shelf mascot/viewer card, and the article back-to-top visibility must all work and match the restored scroll position. Interrupt the room exit animation with Back, then Forward and Leave again; no second navigation may fire.
- Review 3D still frames at 1440×900 and 390×844 in day and night modes. Check that characters read first, the CRT reads second, side light shapes the face and clothes, and contact shadows sit under feet and on the desk. The home entry must show the wooden desk and characters together in one layered scene, and its scroll sequence must be reviewed at 1440×900 and 390×844 in day and night from start, middle, end, and round-trip captures: foreground and midground separate cleanly, the mask covers the screen opening with no gaps, and the next section reads normally. Avoid an isolated cutout on a plain background. Use final-version captures as evidence. Keep the asset list and `/room` exception in [DESIGN.md](../DESIGN.md).

## Experience module privacy and storage

Postcard collection (`lora-postcards-v1`) and atmosphere choice (`lora-atmosphere-v1`) use `localStorage`. Visit trace (`lora-visit-trace-v1`) uses `sessionStorage` per tab. No module sends data, loads remote scripts, calls a model, or asks for location. When storage throws, each module keeps working in memory and shows a visible status message. `test/experiences.test.mjs` covers the pure logic; browser checks cover the real pages at 1440×900 and 390×844.
