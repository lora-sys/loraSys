# loraSys

中文优先的个人品牌与内容中心。Astro 静态输出把 Agent 项目、开发者工具、构建笔记、公开贡献、动漫与收藏组织成可探索的作品档案，由 GitHub Pages 托管；不是后台或动态内容平台。

## 项目判断

1. **站在访客视角。** 页面、项目、文章和提示先说明这是什么、有什么用、下一步看什么。技术感来自真实项目和清晰证据，不来自泛科技特效；外部贡献保留真实来源和贡献边界。
2. **静态数据有来源边界。** `src/data/` 快照由脚本生成，首页策展在 `src/data/project-curation.ts`，不要手改快照绕过脚本。普通导入稿只进 `content-drafts/review/`；公开文章按 `docs/mdx-content-contract.md` 更新，导入不授权修改 CI、依赖、组件或部署。
3. **资产原创、真实、轻量。** 视觉语言、锁定区与生成流程见 [DESIGN.md](./DESIGN.md)，锁定区内容、数据、图片、功能和尺寸不改。动漫与收藏沿用暖白、墨黑与朱红，不使用琥珀黄或青色；角色、字标和文案为本站原创，不复用参考站符号，不用泛化芯片、AI 大脑或霓虹网络代替内容。项目封面表达真实功能，文章配图服务内容，动漫装饰不复刻受版权保护角色。接入前转 WebP，原图和审查材料放仓库外。
4. **交互与性能是发布条件。** 每个互动有明确目标和状态变化，不以无目的的 WebGL、全页鼠标跟随、自动播放或循环动画制造技术感。3D 按需加载，提供静态回退、键盘路径和 reduced-motion；hover 不是访问内容的唯一方法，触摸、键盘和 focus 有等价路径。首屏只加载必要资源，非首屏图声明尺寸并懒加载。细节与获批例外见 `docs/interaction-matrix.md`，人工判断见 `docs/site-quality.md`。

## 共享词汇

- **精选作品**：带 `featuredRank` 的人工策展项目；首页前三个，作品页全部。
- **Archive**：作品页按需展开的完整同步目录，不等于首页精选。
- **规范列表地址**：作品 `/work`，写作 `/writing`；英文 `/en/work`、`/en/writing`。文章保留 `/blog/<id>`，旧列表只做 `noindex` 跳转。
- **External contribution**：外部仓库中的真实贡献，必须显示来源和项目或 PR 链接。
- **同步快照**：由 `bun run sync:github` 生成并校验的 `src/data/*.json`。
- **审核候选**：`content-drafts/review/` 的本地导入结果，默认不发布。
- **审查材料**：截图、视频、拼图、Lighthouse 报告和生成中间图，只能放仓库外。

## 不可违反的边界

- 不猜进程名或端口杀进程；只停止自己启动并记录 PID 的服务。
- 不把开发、清理、导入或测试指向 GitHub Pages、真实用户内容或其他共享可写状态；测试数据用最小本地 fixture。
- 不在页面、组件或共享数据中硬编码机器路径、临时端口、凭据或部署地址；站点路径使用 Astro `BASE_URL`。
- 不把密钥、cookies、账号信息或用户私密内容写入仓库、截图、日志或 fixture。
- 不改写已审核 SVG，不为内容任务新增 workflow、依赖或部署策略；工作流白名单由 `bun run docs:check` 强制。
- 提交、推送、合并、部署和 PR 各自需要维护者明确授权；Conventional Commit，一次一个主题，不创建临时验证分支或日期型 workflow。

## 任务路由

- 博客写作、导入、同步、翻译或维护：按 `.agents/skills/lorasys-blog-writing/SKILL.md`，遵守 `docs/mdx-content-contract.md` 与 `docs/article-translations.md`。
- 构建、预览和同步命令以 `package.json` 为准；部署顺序以 `.github/workflows/deploy.yml` 为准，不在说明中复制脚本步骤。
- `src/` 负责站点呈现，`src/data/` 负责快照与策展，`scripts/` 消化外部 API 和导入格式；展示组件不直接消化 GitHub 原始字段。`packages/pure/` 是锁定主题源，上游改动与站点定制分开。
- 改动检查中英文、首页、作品、文章、移动导航与 hover/focus/active/disabled、空状态、失败、触摸和减少动态；项目、贡献、文章和社交链接保留正确目的地、来源与安全属性（`bun run docs:check` 强制）。
- 发现相邻问题先记录，不偷偷扩大当前任务；规则与任务冲突时说明并等待批准。

## 验证

先做与改动范围匹配的最小检查，不重复未变化的验证。页面、共享样式、同步脚本、数据模型或发布工作流改动必须通过 `bun run check` 和生产构建；需要真实交互时等待真实 DOM 状态，不用任意 `sleep`。首页或作品页涉及图片、脚本或滚动互动时按 [DESIGN.md](./DESIGN.md) 复测 Lighthouse，性能目标 98、TBT 接近 0ms、CLS ≤ 0.03。

文档链接、脚本引用、工作流、页面本地地址、显式 `any`、外链安全属性和上下文预算由 `bun run docs:check` 机械校验；需要放宽时先改校验器和理由，不靠文字提醒绕过。
