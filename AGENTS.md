# loraSys

中文优先的双语个人站。Astro 生成静态页面，GitHub Pages 托管。运行方式见 [README](./README.md)，数据来源与路由见 [开发指南](./docs/README.md)。

## 修改前

- 改界面先看 [设计与锁定区](./DESIGN.md)。未经明确授权，不改锁定区的内容、数据、素材、功能和尺寸，不重写已审核的 SVG。
- GitHub 快照由 `bun run sync:github` 生成，不手改。首页选哪些项目由 `src/data/project-curation.ts` 决定。
- 写作、导入、同步或翻译按 [博客写作流程](./.agents/skills/lorasys-blog-writing/SKILL.md) 操作。普通导入只写 `content-drafts/review/`。内容任务不改组件、依赖、CI 或部署。
- 站内路径使用 Astro `BASE_URL`。保留外链的来源、目标和安全属性。发现无关问题只记录，遇到规则冲突先请维护者确认。

## 操作边界

- 开发、导入、清理和验证只用本地样例，不指向线上站点、真实用户数据或共享可写环境。只按记录的 PID 停止自己启动的服务。
- 不把凭据、Cookie、账号或私密内容写入仓库、日志、截图或样例。代码中不写本机路径、临时端口或部署地址。素材原图、生成中间图和审查用的截图、录屏放仓库外。
- 提交、推送、开 PR、合并和部署分别需要维护者明确授权。提交遵循 Conventional Commits，一次一个主题。不建临时验证分支或按日期命名的工作流。

## 验证

只改文档运行 `bun run docs:check`。改站点运行一次 `bun run build`，已包含 `bun run check`。改同步逻辑另跑 `bun run validate:sync`。按[交互说明](./docs/interaction-matrix.md)手动核对受影响的中英文页面。

除非维护者明确要求，不编写或保留测试、截图比对和性能测量脚本，也不把它们加入构建或 CI。
