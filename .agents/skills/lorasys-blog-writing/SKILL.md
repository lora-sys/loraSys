---
name: lorasys-blog-writing
description: 为 loraSys 撰写、导入、同步、翻译或编辑博客文章，按 unslop 清理文字，并使用现有 MDX 组件统一阅读展示。适用于文章正文、元数据、媒体和内容可视化，不负责站点界面开发或部署。
---

# loraSys 博客写作

以仓库根目录为工作目录。先读 `AGENTS.md`、`docs/mdx-content-contract.md` 和 [文字规则](references/writing.md)。分类以 `src/content.config.ts` 与 `src/data/writing-taxonomy.json` 为准，组件以 `scripts/validate-blog-mdx.mjs` 和 `src/components/blog/mdx/` 为准；冲突时报告，不通过修改校验器或组件绕过。

## 流程

1. 识别新稿、导入、同步、翻译或维护任务，列出源材料、slug、分类、媒体和需保留的增强。普通导入稿进入 `content-drafts/review/`；只有已获授权的同步才直接更新公开目录。
2. 先写读者需要知道的事实。开头说明对象、用途和问题；机制文章讲触发条件、过程与限制，实践文章区分计划、操作、结果和未验证项，指南写前置条件与失败处理。不强制固定标题或段数。
3. 核对事实与来源。区分来源报告、作者实测、推导、示例和个人判断；数字写单位、时间、条件和来源。没有证据就删除结论或标明待核实。
4. 先用普通 Markdown 写成可独立读懂的正文，再按 [展示选择](references/presentation.md) 增加真正减少理解负担的组件。不让读者必须切换标签或运行交互才能理解关键结论。
5. 按文字规则删套话、夸饰、空泛比喻、无来源归因、抽象术语和重复结论。保留有依据的作者判断，一个概念用一个称呼，一句表达一个意思。
6. 核对元数据、媒体和已有增强，运行适用检查，报告修改文件、事实或附件缺口以及实际验证结果。

## 编辑与媒体

已有文章更新前与当前 `main` 比较，保留 slug、首次发布时间、来源身份、公开链接和仍有效的阅读增强；删除或替换时说明失效原因。翻译另外遵守 `docs/article-translations.md`，不自动覆盖译文。

枚举源材料中的图片、文件、视频、音频、embed 和交互 HTML，逐项记录原附件、站点文件、替代品或缺口。缺字节标 `blocked`，重建标 `reconstruction` 并说明不是原附件。图片使用现有本地路径和有意义的 alt；视频与交互 HTML 使用 contract 中的专用组件和允许路径，并保留可读回退。交互 HTML 不得加载远程资源、追踪读者、提交表单或包含凭据。原创资产遵循 AGENTS.md 的 Lora Field Notes 规则，审查材料放仓库外。

## 验证

改文章运行 `bun run content:validate`，公开内容交付前按 AGENTS.md 完成 `bun run check` 和生产构建。`content:validate` 不扫描审核候选；验证候选时在仓库外隔离复制，不把候选放进真实公开目录。校验通过不改变审核状态，也不代替 MDX 编译或生产构建。

有交互或新增可视化时检查生产预览的桌面、窄屏、键盘和减少动态模式。懒加载图片先滚入视口，再等待 `complete` 和 `naturalWidth`。不启动浏览器或开发服务器来验证纯文档改动。
