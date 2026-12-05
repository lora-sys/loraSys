# loraSys

中文优先的个人品牌与内容中心，由 Astro 静态输出托管在 GitHub Pages。这里不是后台或动态内容平台。

## 内容任务边界

- 站在访客视角。文章先说明对象、用途和问题，保留真实来源与证据边界。
- 已获授权的 Notion 同步按 `content-sync/` 清单和 `docs/mdx-content-contract.md` 更新公开文章，不授权修改 CI、依赖、组件或部署。
- 博客写作、导入、同步、翻译或维护使用 `.agents/skills/lorasys-blog-writing/SKILL.md`。
- 普通导入稿只进 `content-drafts/review/`，默认不发布。
- 不把密钥、cookies、账号信息或用户私密内容写入仓库、日志或 fixture。
- 不把开发或测试指向 GitHub Pages、真实用户内容或其他共享可写状态。
- 发现相邻问题先记录，不扩大当前任务范围。

## 验证

- 改文章运行 `bun run content:validate`。
- 公开内容交付前完成 `bun run check` 和生产构建。
- 验证通过不改变审核状态，也不代替 MDX 编译或生产构建。
