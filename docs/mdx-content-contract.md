# 文章与翻译

## 导入与审核

把源 HTML 放在仓库外，在仓库根目录运行：

```bash
bun run article:import --input ../article.html --title "文章标题" --source-url https://example.com/article
```

导入器只在 `content-drafts/review/` 生成标有 `needs-review` 的本地草稿，不下载图片。审核稿默认用 Markdown，也可加 `--format mdx`。遇到同名文件，导入器会停止。用 `--output` 指定审核目录内的新文件名，保留已有审核稿。

先确认来源、授权和署名，再核对附件、链接、代码和元数据。获批后把审核稿整理成 MDX，正式文章统一保存为 `src/content/blog/<slug>.mdx`。`bun run content:validate` 会拒绝公开目录中的 `.md`，不扫描审核稿，也不改变审核状态。

## 正文与链接

- 换论点时空一行。连续步骤用列表，引用用 Markdown 引用块。自测题和答案一一对应。
- 插图另起一段。需要图注时用 `figure` 和 `figcaption` 把说明放在图下，正文仍要交代读图结论。
- 文件名、配置键和示例域名用行内代码。把来源链接放在对应事实旁，确认链接确实指向所述文件或资料。站内延伸阅读优先链接同语言的 `/blog/<id>`。

## 元数据与媒体

- [文章结构](../src/content.config.ts) 要求 `title`、`description`、`publishDate`、`contentType` 和 `topics`。标题最多 60 个字符，摘要最多 160 个字符。按[分类表](../src/data/writing-taxonomy.json)填写类型、1 至 5 个不重复的主题和可选的 `series`。
- 更新时保留 slug、首次发布日期、已有分类和历史 `tags`。更换文件格式时保留 `/blog/<id>` 永久地址。
- 图片放入 `src/assets/blog/<slug>/`，补齐描述性 alt。替换已审核的封面或图解时，重新审核并同步更新文章和 `src/data/blog-visuals.json`。插画不能充当实测证据。

## 翻译

每个语言版本单独写一篇，使用自己的 `/blog/<id>` 和 canonical。语言默认 `zh-CN`。译稿用 `translationOf` 指向原文的 slug。例如 `free-vision-skill-en.mdx` 的英文译稿声明如下：

```yaml
language: 'en-US'
translationOf: 'free-vision-skill'
```

原文无需反向字段，站点自动生成语言切换和双向 `hreflang`。同一原文每种语言只保留一篇译稿。译稿须指向另一种语言的原文，公开译稿不能指向草稿。

注明译文身份，保留原文发布日期和更新日期。逐节核对事实、来源和代码行为，也要对照组件、媒体和图中文字。原文变更后单独校对译稿，不自动覆盖。

## 组件

正文应能独立读懂。引用和表格用 Markdown。图表只解释正文已有的关系和数据，标题、图例、单位与提示跟随文章语言。标明数据来源，推算值给出算式，示例须注明。

| 组件                | 适用内容                          | 静态字符串参数与上限                                                             |
| ------------------- | --------------------------------- | -------------------------------------------------------------------------------- |
| `Callout`           | 定义、限制、提醒                  | `tone` 选 `note`、`tip`、`warning` 或 `data`，可加 `title`，内容写 Markdown      |
| `StatStrip`         | 2 至 4 个有出处的数字，不用估算值 | `stats="数值::标签\|数值::标签"`，用 `source` 注明来源                           |
| `ProcessSteps`      | 顺序操作                          | `steps="标题::说明"`，最多 7 步                                                  |
| `ComparePanel`      | 同条件下的两种方案                | `leftTitle`、`rightTitle`、`left`、`right`，每侧最多 6 项                        |
| `OptionTabs`        | 分别查看 2 至 4 个选项            | `items="标签::摘要::细节一;;细节二"`                                             |
| `DataChart`         | 数值对比                          | `title`、一一对应的 `labels` 和 `values`，最多 12 个非负数，用 `source` 注明来源 |
| `ArchitectureStack` | 架构分层                          | `layers="名称::摘要::细节"`，最多 6 层                                           |
| `EvidenceFlow`      | 证据来源与去向                    | `items="名称::说明"`，最多 6 项                                                  |
| `TraceExplorer`     | 执行轨迹                          | `steps="名称::状态::说明"`，最多 8 步                                            |

多项用 `|` 分隔，字段用 `::` 分隔，选项内的细节用 `;;` 分隔。内容含分隔符时改用 Markdown。流程图用 `mermaid` 围栏代码块，复杂图按章节拆分。

[文章路由](../src/pages/blog/[...id].astro) 统一注入[白名单组件](../scripts/lib/mdx-components.mjs)。正文不写导入、导出或 JavaScript 表达式。禁用脚本、样式块、内联事件和嵌入页面，也禁用 `client:*`、`set:html` 和 `is:inline`。代码与 JSON 示例放在围栏代码块内。链接用 Markdown 语法。
