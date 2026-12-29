# Blog MDX content contract

`src/content/blog` accepts Markdown and MDX. Existing `.md` articles stay unchanged until a content update.

## Import a local HTML draft

1. Save the HTML file outside the repository. Run this command from the repository root:

   ```bash
   bun run article:import --input ../article.html --title "Article title" --source-url https://example.com/article
   ```

2. The importer creates `content-drafts/review/` on demand. Git ignores this directory. The importer writes a Markdown draft with `status: needs-review`. It does not download images or publish the article.
3. Check the title, source, rights, attribution, images, links, code blocks, and frontmatter. After approval, move the article to `src/content/blog/` and run `bun run content:validate`.

Use `--format mdx` for MDX. The importer resolves relative `--output` paths from the repository root. Output files must stay in the review directory and end in `.md` or `.mdx`. Run `bun run article:import --help` for all options.

## Classification

Every published article declares `contentType`, `topics`, and `publishDate`; `series` is optional. Canonical IDs live in `src/data/writing-taxonomy.json`. `src/content.config.ts` and `bun run content:validate` reject missing or unknown values, empty or duplicate topics, and more than five topics.

A type describes what the reader gets, a topic describes the subject, and a series groups installments. Language is separate. Preserve reviewed classifications and historical `tags`.

## Security boundary

MDX is declarative content, not application code. `scripts/validate-blog-mdx.mjs` rejects imports, exports, JavaScript expressions, scripts, inline handlers, client directives, iframes, objects, embeds, `set:html`, `is:inline`, and components outside its allowlist. Mermaid stays in fenced `mermaid` blocks rendered by the route with strict security. Keep ordinary Markdown for blockquotes and tables.

## Component selection

Use Markdown unless a component reduces reading effort. Do not repeat the same information in prose and several components. Keep the body understandable without opening tabs or running an interactive artifact.

| Component | Use | Syntax and limits |
| --- | --- | --- |
| `Callout` | Source-backed warning, limitation, definition, or note | `tone="note\|tip\|warning\|data"`, optional `title`, Markdown children |
| `StatStrip` | Two to four compact source values | `stats="value::label\|value::label"`, required `source`; never estimate values |
| `ProcessSteps` | A real ordered workflow | `title="..."`, `steps="heading::body\|heading::body"` |
| `ComparePanel` | Two approaches or states under the same conditions | `title`, `leftTitle`, `left`, `rightTitle`, `right`; lists use `\|` |
| `OptionTabs` | Two to four real alternatives | `items="label::summary::detail one;;detail two\|..."`; use a table when comparison is easier |
| `DataChart` | Small numeric comparison or ordered series | `labels` and `values` use `\|`; at most 12 non-negative values; include `source` |
| `ArchitectureStack`, `EvidenceFlow`, `TraceExplorer` | An architecture, evidence path, or trace the article explains | Read the component props and an existing article first; never present an example as a real run |

The `|`, `::`, and `;;` characters separate component fields and items. Use Markdown when content needs those characters. Do not guess unsupported escaping. Component props are static strings; code, JSON, and brace examples belong in fenced code.

Mermaid is for a flow, sequence, state model, or architecture already explained in the article. Do not add it for decoration. Every relationship needs support in the body or source. Keep diagrams readable on mobile and split complex diagrams to match the corresponding sections.

Use `DataChart` only when the source provides suitable numbers or the article shows the derived arithmetic. Label illustrative values as examples, never as measurements.

## Media and overrides

- Copy images to `src/assets/blog/<slug>/`.
- Keep the reviewed covers and diagram records in `src/data/blog-visuals.json`. The covers are illustrations, not source evidence. Review each replacement and update the article and manifest together. Run `bun run content:validate` to check that they match.
- Do not change factual claims or add unsupported numbers for presentation.

## Maintenance

An article may move from `.md` to the same-slug `.mdx` without changing its public URL. Prefer Mermaid, local images, `Callout`, `StatStrip`, and `DataChart` over large inline SVG blocks.

Editorial review may shorten repetition, split dense paragraphs, and remove promotional claims. Keep measured, illustrative, and source-reported numbers distinct.
