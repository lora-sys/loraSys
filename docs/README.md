# 开发指南

[本地运行](../README.md#本地运行) · [操作权限与验证](../AGENTS.md) · [设计与锁定区](../DESIGN.md) · [交互与隐私](./interaction-matrix.md) · [文章与翻译](./mdx-content-contract.md)

## 从哪里改

| 任务               | 入口                                                                                                                                                                                                             |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 改站点信息或页面   | 站点配置在 `src/site.config.ts`，路由在 `src/pages/`，中英文页面共用 `src/components/` 和 `src/layouts/`。                                                                                                       |
| 调整作品展示       | 在 `src/data/project-curation.ts` 改精选名单和已下线的链接。中英文作品页共用六个候选项目，首页和关于页取前四个候选中可用的前三项。完整档案另按 `archiveOrder` 排列精选项目，搜索索引也从该排名取得「精选」分类。 |
| 更新 GitHub 数据   | `scripts/` 负责同步，页面读取 `src/data/` 中的快照。用 `scripts/contribution-overrides.json` 指定展示哪些外部贡献，注明参与范围并链接到原项目或 PR。                                                             |
| 改文章渲染         | `src/plugins/` 处理标题、链接和代码块。网页和 RSS 共用[组件映射](../src/components/blog/mdx/components.ts)。新增组件时同步更新白名单和[组件表](./mdx-content-contract.md#组件)，核对订阅中的静态内容。           |
| 添加游戏或评测作品 | 在 `src/data/games.ts` 登记双语信息、实机截图、运行路径、原件哈希和托管改动。HTML 放在 `public/games/runtime/`，截图放在 `public/images/games/`。                                                                |

命令以 [package.json](../package.json) 为准。生产构建包含 Pagefind 索引，运行 `bun run preview` 可在本地查看。推送到 `main` 会触发 [GitHub Pages 部署](../.github/workflows/deploy.yml)。

部署时，`quality` 作业把四份 JSON 和项目 WebP 海报一起交给 `build`。还原后，`bun run validate:sync` 检查快照、汇总报告和海报。外部贡献刷新失败时，只保留当前名单内的缓存记录，沿用上次成功时间。页面按 `sync-report.json` 中各自的时间展示数据，提示数只读报告的 `warnings`。首页近况来自 `src/data/now-timeline.ts`，最新文章按发布日期排序。

## 路由与搜索

- 用 `src/i18n/site.ts` 的 `withBasePath` 生成站内链接。作品和写作分别用 `/work`、`/writing`，英文列表加 `/en` 前缀。写作筛选沿用 `/writing/<kind>/<value>` 和 `/writing/language/<language>`。
- `src/utils/writing-index.ts` 先筛选文章，再把推荐和列表分开。中文列表按 `blogPageSize` 分页。英文页保留当前分类的全部语言版本，浏览器根据网址切换显示语言。
- 文章永久地址为 `/blog/<id>`。旧列表 `/projects`、`/blog` 及旧分页只做 `noindex` 跳转，保留查询参数和锚点。英文文章别名 `/en/writing/<id>` 指向原文或译文各自的永久地址。
- `src/components/BaseHead.astro` 生成标题、摘要、canonical、语言链接和分享信息。结构化数据见 `src/utils/seo.ts` 与 `src/components/seo/`，只写有来源的事实。新建双语页面时核对双向 `hreflang` 和 `x-default`。
- 改公开路由时核对 `astro.config.ts` 的站点地图过滤规则，以及 `robots.txt`、`llms.txt`、`llms-full.txt` 和 RSS 的链接。两份 LLM 索引用绝对地址。修改 AI 爬虫访问策略须经维护者确认。

## 代码来源

本站直接使用 Astro、MDX、UnoCSS 和 Pagefind。部分代码改编自 CWorld 的 [Astro Theme Pure v4.1.4](https://github.com/cworld1/astro-theme-pure/tree/0c42dd864fb1be533c606f88543f65cb551c0547)，按 [Apache-2.0](../LICENSE) 许可使用。改编范围包括明暗模式、文章渲染插件，以及目录、分页、返回顶部和箭头链接组件。
