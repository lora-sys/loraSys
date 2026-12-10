# Blog MDX content contract

`src/content/blog` accepts Markdown and MDX. Existing `.md` articles stay unchanged until a content update.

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
| `KeyPoints` | Three to five supported takeaways | `title="..."`, `items="heading::body\|heading::body"` |
| `ProcessSteps` | A real ordered workflow | `title="..."`, `steps="heading::body\|heading::body"` |
| `ComparePanel` | Two approaches or states under the same conditions | `title`, `leftTitle`, `left`, `rightTitle`, `right`; lists use `\|` |
| `OptionTabs` | Two to four real alternatives | `items="label::summary::detail one;;detail two\|..."`; use a table when comparison is easier |
| `DataChart` | Small numeric comparison or ordered series | `labels` and `values` use `\|`; at most 12 non-negative values; include `source` |
| `ArchitectureStack`, `EvidenceFlow`, `TraceExplorer` | An architecture, evidence path, or trace the article explains | Read the component props and an existing article first; never present an example as a real run |
| `MediaVideo` | Local video | `src` under `/media/blog/`; native controls, `preload="metadata"`, no autoplay or loop |
| `InteractiveHtml` | Self-contained local artifact | `src` under `/artifacts/blog/`; sandboxed, no same-origin privileges, readable text or table fallback |

Interactive HTML must not load remote resources, track readers, submit forms, or contain credentials.

The `|`, `::`, and `;;` characters separate component fields and items. Use Markdown when content needs those characters. Do not guess unsupported escaping. Component props are static strings; code, JSON, and brace examples belong in fenced code.

Mermaid is for a flow, sequence, state model, or architecture already explained in the article. Do not add it for decoration. Every relationship needs support in the body or source. Keep diagrams readable on mobile and split complex diagrams to match the corresponding sections.

Use `DataChart` only when the source provides suitable numbers or the article shows the derived arithmetic. Label illustrative values as examples, never as measurements.

## Media and overrides

- Copy images to `src/assets/blog/<slug>/`, videos to `public/media/blog/<slug>/`, and interactive HTML to `public/artifacts/blog/<slug>/`. Use the dedicated components for video and HTML.
- Preserve reviewed hero overrides in `content-sync/blog-visuals.json`; they are editorial illustrations, not source evidence. `content:validate` rejects silent removal. Replace an override only after image QA, updating the article and manifest together.
- Do not change factual claims or add unsupported numbers for presentation.

## Maintenance

An article may move from `.md` to the same-slug `.mdx` without changing its public URL. Prefer Mermaid, local images, `Callout`, `StatStrip`, and `DataChart` over large inline SVG blocks.

Editorial review may shorten repetition, split dense paragraphs, and remove promotional claims. Keep measured, illustrative, and source-reported numbers distinct.
