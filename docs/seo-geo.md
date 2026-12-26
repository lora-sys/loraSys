# SEO and GEO contract

The site is static and bilingual. Search metadata and machine-readable facts are release assets, not optional decoration.

## Search metadata

- The release audit checks each indexable HTML page for one descriptive title, one meta description, one canonical URL, Open Graph data, Twitter data, and structured data. Legacy redirects require title, description, and canonical metadata.
- Chinese and English routes use matching `hreflang` pairs and an `x-default` value.
- Legacy writing lists remain `noindex`; core product routes remain indexable.
- `robots.txt` declares the sitemap and the LLM entry point.
- The sitemap includes both map routes and excludes legacy duplicates.

## Structured data

- `WebSite` declares the publisher and site search action.
- `Person` declares the author, role, skills, and verified social profiles.
- `WebPage` connects each URL to the website and author.
- Article routes add `BlogPosting` and `BreadcrumbList`; profile routes add `ProfilePage`; supported collection routes add `CollectionPage`.

Do not add awards, citations, employers, or facts that are not present in the repository data.

## Generative engine discovery

- `/llms.txt` is the short index of core routes, recent writing, and feeds.
- `/llms-full.txt` is the detailed brief with identity, featured projects, recent articles, contact routes, and feeds.
- Both endpoints are plain Markdown with absolute URLs and stable headings.
- AI crawlers are currently allowed. Changing that policy requires an explicit product decision.

## Release audit

`bun run build` runs the release audit, which includes the rendered SEO/GEO checks. `bun run seo:check` runs the same rendered HTML metadata, canonical origins, structured-data parsing, core-route coverage, LLM files, robots, and sitemap checks independently against an existing build; `scripts/audit-release.mjs` also covers the broader route and asset audit.

## Font assets

- English display text uses Patrick Hand; English body text uses the platform system font.
- Chinese display text uses a site-specific LXGW WenKai subset. The subset is generated from the official SIL OFL font and includes only characters present in the repository.
- The license is stored at `src/assets/fonts/OFL-LXGW-WenKai.txt`.
- Regenerate the subset after adding new Chinese display copy. Keep the source font outside the repository and run `pyftsubset` with `--flavor=woff2 --layout-features='*' --no-hinting`.
