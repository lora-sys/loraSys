# 界面设计

首页先介绍 Lora 正在做的事，再引导访客看作品、读文章或联系作者。内页以阅读为主。沿用暖白纸面、墨黑文字和少量朱红，梅枝留在四周，正文上不叠装饰。

## 锁定区

- 保持首页栏目顺序、文章排版和双页翻书布局。首页默认展示摊开的手稿，`?hero=c` 只用于查看掀纸角版本。两版保留相同的介绍、作品、写作、联系、游戏和模型评测入口。
- 动漫与收藏锁定 [PersonalShowcase](./src/components/lora/PersonalShowcase.astro)、[ArchiveShelf](./src/components/lora/ArchiveShelf.astro)、`src/data/showcase.ts`、`public/images/anime/` 和 `public/images/favorites/`。保留内容、来源、图片、尺寸和无脚本列表。保留 `#library` 和 `#collection` 两个锚点，背景不透出梅枝。
- 书架可调范围限于外层观察区域、时间轴刻度与指针、磁带外观与拖动反馈、惯性吸附、选中磁带的抽出与退让。详情面板只调整内部布局、滚动、焦点、来源标签格式与开关通知。
- 书架的色彩调整限于暖纸色阶、深色网点与底板，以及 `[data-personal-showcase]` 内的状态颜色。保留局部无衬线字体和依赖的全局变量，不用琥珀黄或青色。改共享样式时核对书脊、文字和详情面板。

## 样式与素材

[样式目录](./src/assets/styles/) 中，`app.css` 和 `global.css` 定义基础样式，`studio.css` 管页头页脚，`home.css` 管首页，`inner-pages.css` 管内页。写作列表单独引入 `writing-index.css`。

- 复用明暗主题变量。固定浅色的书页和卡片要保持深色文字。正文对比度至少 4.5:1，大字和必要图形至少 3:1。主要按钮和触控区域至少 44 × 44 px，正文链接保持行内。
- 图标通过 [Icon.astro](./src/components/ui/Icon.astro) 使用共享图集。装饰箭头用 `arrow-ne` 或 `arrow-right`，其他方向用于返回、翻页等操作。品牌标识用原创 Mochi。
- 字体在本地加载，保留[字体许可](./src/assets/fonts/)。新增中文标题用字后，从仓库外的原字体重新生成 `lxgw-wenkai-subset.woff2`，使用 `pyftsubset` 的 `--flavor=woff2 --layout-features='*' --no-hinting` 参数。
- 角色、字标和文案用原创素材。项目封面展示实际功能，文章插图解释正文，动漫装饰不复刻受版权保护的角色。新增图片转 WebP，声明尺寸，首屏外懒加载。
- 梅枝由 [plum-art.mjs](./scripts/plum-art.mjs) 离线生成。将 `PLAYWRIGHT_MODULE` 指向本地 Playwright 入口，再运行 `node scripts/plum-art.mjs src/assets/art`。页面只加载对应宽度的枝干和花苞图，不加载 p5。

操作反馈、键盘路径和动效停止条件见[交互说明](./docs/interaction-matrix.md)。
