# Blog MDX content contract

`src/content/blog` accepts Markdown and MDX. New Notion-synchronized articles use `.mdx`; existing `.md` articles can stay unchanged until they need a content update.

## Writing classification

Every published article declares `contentType`, `topics`, and `publishDate`. `series` is optional. The canonical IDs, labels, and source mappings live in `src/data/writing-taxonomy.json`; `src/content.config.ts` and `bun run content:validate` reject missing or unknown values, empty topic lists, duplicate topics, and more than five topics.

A type describes what the reader gets (`technical`, `projects`, `guides`); a topic describes the subject; a series groups installments. Language stays a separate field. Source metadata has priority over title or tag guesses. If a source type is absent, unknown, or conflicts with a reviewed article, block the candidate for review instead of defaulting to `technical`. Preserve reviewed classifications and historical `tags`; do not rewrite an article's purpose to fit a source record.

## Security boundary

Synchronized MDX is declarative content, not application code. `scripts/validate-blog-mdx.mjs` enforces the mechanical part: no `import`/`export`, no JavaScript expressions, no scripts, inline handlers, client directives, iframes, objects, embeds, `set:html`, or `is:inline`; custom components must be on its allowlist. Mermaid stays in fenced `mermaid` blocks rendered by the route with strict security. Native Markdown blockquotes and tables are mapped to site renderers, so articles keep ordinary syntax.

## Approved components

### Callout

Use for a source-backed warning, limitation, definition, or implementation note. Allowed tones are `note`, `tip`, `warning`, and `data`.

```mdx
<Callout tone="warning" title="边界">
这项机制减少凭据暴露面，但不会替代目标 API 的权限控制。
</Callout>
```

### StatStrip

Use when the source already contains two to four compact headline values. Do not invent or estimate numbers to fill the component. Each item uses `value::label`; items are separated with `|`.

```mdx
<StatStrip
  stats="55k::全部工具定义上下文|85%+::按需搜索减少量|3–5::建议常驻工具数"
  source="Source: Anthropic Tool Search documentation"
/>
```

### KeyPoints

Use for three to five takeaways already supported by the article.

```mdx
<KeyPoints
  title="读完先记住"
  items="工具发现::先缩小候选范围|权限控制::搜索结果不等于调用权限|上下文预算::只加载当前任务需要的定义"
/>
```

### ProcessSteps

Use for a real ordered workflow. Each step uses `heading::body`, separated by `|`.

```mdx
<ProcessSteps
  title="一轮工具发现"
  steps="理解任务::判断需要哪类能力|搜索目录::只找相关工具|加载定义::把候选 Schema 放回上下文|执行校验::调用后检查结果与权限"
/>
```

### ComparePanel

Use when the article already contrasts two approaches or states.

```mdx
<ComparePanel
  title="两种凭据路径"
  leftTitle="Secret 进入 sandbox"
  left="原始值可读|日志可能泄露"
  rightTitle="Host boundary 注入"
  right="sandbox 不持有原始值|只对批准目标注入"
/>
```

### OptionTabs

Use for two to four real alternatives, layers, or modes that readers benefit from inspecting one at a time. Each item uses `label::summary::detail one;;detail two`; items are separated with `|`. Do not use it when a list or table is easier to scan.

```mdx
<OptionTabs
  title="Three architecture layers"
  items="tau_ai::Provider adaptation::Normalizes provider streams;;Does not know the UI|tau_agent::Agent core::Owns messages, tools and run events;;Does not render a terminal|tau_coding::Application layer::Adds coding tools, sessions and interfaces;;Consumes core events"
/>
```

### DataChart

Use for a small numeric comparison or ordered series with values explicit in the source or clearly labeled derived arithmetic. `labels` and `values` use `|`; the component accepts at most 12 non-negative values and renders a compact interactive bar chart.

```mdx
<DataChart
  title="每轮工具上下文"
  description="示意数据必须来自文章已核对的数据。"
  labels="方案 A|方案 B"
  values="55000|8200"
  suffix=" tokens"
  source="Source: cited benchmark or article data"
/>
```

### MediaVideo

Use for a local video under `public/media/blog/<slug>/`. The component accepts only `/media/blog/` paths and uses native controls with `preload="metadata"`; it never autoplays or loops.

```mdx
<MediaVideo src="/media/blog/example/demo.mp4" title="Demo" caption="Source note" />
```

### InteractiveHtml

Use for a self-contained artifact under `public/artifacts/blog/<slug>/`. The component accepts only `/artifacts/blog/` paths and renders a sandboxed frame with scripts allowed but no same-origin privileges. Artifacts must not contain secrets, analytics, remote scripts, form submission, or privileged browser APIs. Keep a readable text or table fallback for RSS and accessibility.

```mdx
<InteractiveHtml
  src="/artifacts/blog/example/dashboard.html"
  title="Interactive dashboard"
  height="620"
  caption="Data scope matches the article."
/>
```

## Conversion rules for Notion

- Keep headings, paragraphs, lists, quotes, links, GFM tables, code blocks, equations, images, and `details` native. Remove Notion-only placeholders such as `<table_of_contents/>`; the site generates its own table of contents.
- Invent media before claiming a page is synchronized: image, file, video, audio, embed, and HTML attachment. A missing attachment is `blocked`; a rebuilt experience is `reconstruction` and must say it is not the original.
- Copy images to `src/assets/blog/<slug>/`, videos to `public/media/blog/<slug>/`, and interactive HTML to `public/artifacts/blog/<slug>/`. Render videos and HTML with their dedicated components.
- Preserve reviewed hero overrides in `content-sync/blog-visuals.json`; they are editorial illustrations, not source evidence. `content:validate` rejects silent removal. A genuinely updated source visual may replace an override after image QA, with the article and manifest updated together.
- Use Mermaid only for a flow, sequence, state model, or architecture the article already explains. Use `StatStrip` or `DataChart` only when the source provides suitable numbers; otherwise omit them.
- Do not change factual claims or add unsupported numbers for presentation.

## Legacy article maintenance

- An article may move from `.md` to the same-slug `.mdx`; the public URL must not change.
- Prefer Mermaid, local images, `Callout`, `StatStrip`, and `DataChart` over large inline SVG blocks.
- Editorial review may shorten repetitive prose, split long paragraphs, remove promotional claims, and clarify whether numbers are measured, illustrative, or source-reported. Do not turn illustrative numbers into measured results.
- Record completed reviews in `content-sync/editorial-maintenance.json`. Reopen an entry only for source changes, factual corrections, broken media, or a documented contract violation.
