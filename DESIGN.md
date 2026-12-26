# DESIGN

全站设计基线。真实 Astro 页面沿用同一套 Bento 语言，不维护独立原型。交互状态、键盘路径与停止条件以 [docs/interaction-matrix.md](./docs/interaction-matrix.md) 为准；本文记录视觉语言、资产与锁定区约束。

## 北极星

首页是一张有个性的工作台，内页是同一套纸张上的编辑稿。真实作品与写作是主角，梅枝从四边生长，中心保留阅读留白。

首屏由名字、一句定位、三个导航动作和当前项目笔记构成，不放悬浮 OS/AI 物件与徽标。原创插画后方保留轻微旋转的纸层，移动端单列，无自动动画；插画右下的睡犬以 `Mochi` 标签标明身份，与 404 页叙事对应。屏幕外框、底座和键盘保留纸张质感，键帽标注 QWERTY 字符。

实验室采用与作品页一致的编辑目录：序号、项目、摘要、技术栈和完整记录入口。中英文共用组件与数据结构；记录页区分已有结果与未提供的测试证据；目录左列保留间距，CSS 3D 方块图标不被左边缘裁切。

3D 是可选体验，不替代静态内容。音乐唱机、纸鹤背景伙伴、WebGL 书架、房间、专注钟、信封、书页、动漫卡、地图地标与项目装置按需加载；WebGL 不可用、上下文丢失或加载失败时保留完整静态回退，收起、页面隐藏或 reduced-motion 时停止循环。

## 样式与表面

样式职责：`src/assets/styles/global.css` 与 `app.css` 定义全局基础，`home.css` 描述首页，`studio.css` 描述共同页头页脚和入场，`inner-pages.css` 描述内页阅读层级，`writing-index.css` 只被写作列表引入，`paper-depth.css` 与 `microinteractions.css` 提供纸面深度与微交互。

暖浅灰画布配米白微阴影卡，近黑色文字，橘色只用于当前状态和少量花苞。深色使用近黑画布和抬升的深色表面。文字颜色必须对实际表面达到 4.5:1，装饰描边不承担含义。小字（<15px）的二级信息与元信息使用 `--muted-foreground`；固定浅色表面上的强调色不能继承随主题翻转的令牌，例如书页 `--fb-accent` 固定为 `hsl(18 70% 33%)`。

首页 `.studio` 定义 `--machine-*`、`--spotlight-*`、`--chip-*` 与 `--control-*` 令牌，`html.dark .studio` 提供对应的深色值。机器外框、键盘和精选项目卡等表面随主题切换；深色精选项目图改用普通混合并压暗以适配纸面。梅枝在深色下改用浅暖枝干与亮珊瑚花苞；页头头像增加浅色纸面圆底以保持轮廓清楚。

写作列表保留自己的角色令牌，强调色为 `hsl(18 77% 33%)`，与全站一致；语言徽章使用轻量边框和圆角。

## 字体

- LXGW WenKai：中文展示标题，手写楷体，与英文 Patrick Hand 对应。
- Manrope：中文正文，200 到 800，可变字重。
- Space Grotesk：中文标题的回退字体，300 到 700，可变字重。
- Patrick Hand：英文页面标题与展示文字。
- system-ui：英文正文，跟随操作系统原生无衬线。
- IBM Plex Mono：等宽标记与代码辅助信息，400。
- 中文回退：PingFang SC、Microsoft YaHei、系统无衬线。

字体由本地文件提供，不请求 CDN；英文展示字体与中文字体子集按语言预载，正文主字体按页面加载。`BaseHead.astro` 是唯一样式入口，不在页面或 `studio.css` 重复声明。许可文本随资产保留：`src/assets/fonts/OFL-LXGW-WenKai.txt`、`src/assets/fonts/ibm-plex-mono-OFL.txt`、`src/assets/fonts/manrope-OFL.txt`、`src/assets/fonts/space-grotesk-OFL.txt`。新增中文展示文案后重新生成子集：源字体放在仓库外，用 `pyftsubset` 加 `--flavor=woff2 --layout-features='*' --no-hinting`。

## 图标与音乐

全站图标统一由 `src/components/ui/Icon.astro` 从共享 lora-icons `sprite.svg` 渲染；品牌标用 `brand-github` 等 `brand-*` 墨黑细线字形，按 16/20/24px 三档使用。装饰箭头只用 `arrow-ne`（↗）与 `arrow-right`（→）；`arrow-left`、`arrow-up`、`arrow-down` 仅用于有方向语义的功能控件（返回、上一页、返回顶部等），且全部通过 `Icon.astro` 渲染。深色表面与文章目录滚动条使用主题令牌，不保留厚重的默认滚动条。

首页音乐卡默认展示完整的静态唱机海报；Spotify 嵌入是唯一音频 authority 与唯一可见曲目标题来源，只由 `playback_update` 事件驱动状态，常驻单一 iframe 并在暂停时仅隐藏视觉。唱片标签、移动端黑胶徽章、44px 控件与 reduced-motion 行为见 `docs/interaction-matrix.md`。曲目名称、艺人和发行信息由 `data-tracks` 单一数据源驱动；封面图保留，`.track-note` 只保留外部链接。

地图坐标以 `src/data/travel-places.ts` 为唯一来源（西安 `34.3416, 108.9398`，鹿儿岛 `31.5966, 130.5571`）；`TravelMap.astro` 不内置另一套坐标。地标灯光与材质沿用 `phase2-common.ts` 的共享舞台曝光和 `landmarkStone`/`landmarkVermilion` 材质，浅色下西安塔保留细节与奶油/朱红分离，深色下同样可读。首页与关于页的紧凑地图带 `data-pagefind-ignore="all"`，只有 `/map` 页面进入搜索索引。

页头、页脚、写作列表、近况与关于页的头像和插画统一使用原创 Mochi 标识 `public/favicon/lora-mark-180.png`。搜索快捷键徽标以两个独立按键元素显示 `⌘ K` / `Ctrl K`；收藏数量不补零（如 `/ 5`），列表项序号保持两位补零（如 `01`）。

收藏区同时提供 `#library` 与 `#collection` 两个原生锚点：`#library` 是真实 section，`#collection` 是它内部的零高度 alias，两者共用同一滚动位置；`html` 的 `scroll-padding-top: 6.5rem` 与两个锚点的 `scroll-margin-top: 5.5rem` 让标题停在固定页头下方。作品页大面板与房间场景在深色模式下使用深色表面与弱化画布，不改变房间 3D 几何；写作页、书脊与档案色带用奶油、朱红和墨黑令牌。

## 构图

首页保留三个主项目、最近写作、实时西安钟、联网状态、可暂停工作流、按需 Spotify、图标联系页尾和原书架。项目原图已有图内标题时，用同色纸面遮住重复标题，不让正文压住图内文字。

首页 Hero 下方、精选作品之前有键盘可达的章节锚点导航 `.section-jump`（作品、文章、方法、收藏、关于），复用 `Icon.astro` 与 `--border`/`--muted-foreground` 令牌，只链接到已有 `id`，不改变 Hero 或章节顺序。紧随其后的 `.site-update` 是「最近更新」入口，链接到 `/now`。

## 背景与动效

入场只做一次淡入和轻微位移。滚动不接管，长文段落不逐段动画。暂停、手动选择、鼠标停留、键盘焦点、标签页隐藏和减少动态都有确定状态。

原创梅枝使用 `scripts/plum-art.mjs` 的 p5 instance mode 离线生成，固定 seed `73129`，结果在 `src/assets/art/`。运行命令：

```sh
PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node scripts/plum-art.mjs src/assets/art
```

站点使用两张轻量透明 WebP，宽屏与窄屏均固定全屏背景，梅枝从四边进入、中心弱化；图片不跟鼠标、不持续绘制、不改变布局。页脚签名旁的静态梅枝回应同一形态。减少动态与无 JavaScript 直接显示终态。p5 保持开发依赖；运行期 p5 会请求 CDN 翻译文件并触发 CSP 不允许的 `eval`，所以不进入客户端包。

## 路由

- 中文作品列表：`/work`；中文写作列表：`/writing`；英文为 `/en/work`、`/en/writing`。
- 写作分类与语言筛选使用 `/writing/<kind>/<value>`、`/writing/language/<language>`，英文使用对应 `/en/writing` 前缀。
- 文章永久地址保持 `/blog/<id>`，英文别名与 RSS 保留；旧分类、语言页和写作分页是 `noindex` 静态跳转，不是第二套内容。
- `/projects`、`/blog` 旧列表与旧写作分页只保护外链和书签，跳转保留查询与散列。
- 404 提供中文 `/404` 与英文 `/en/404`，页头语言切换在桌面与移动菜单中双向可达；两个页面均为 `noindex`，英文 404 不进入 sitemap。
- 内部链接只指向规范地址。站点政策只有一个规范地址 `/terms`，分区锚点为 `#privacy`、`#terms`、`#copyright`、`#disclaimer`；页脚与配置链接指向这些锚点。

## 锁定区契约

动漫与收藏的下列文件默认锁定：`PersonalShowcase.astro`、`ArchiveShelf.astro`、`src/data/showcase.ts`、`public/images/anime/`、`public/images/favorites/`。

锁定区保持原样，仅外层观察边界可调整；数据、ArchiveShelf、图片、布局几何不动。当前允许的例外只有：`ArchiveShelf.astro` 的 timeline 刻度、标签尺寸与可读性，时间轴区域隐藏自定义光标并恢复原生指针，以及深色 `--shelf-halftone` 与 `.shelf-floor` 暖色纸阶；`PersonalShowcase.astro` 中 modal 的 flex、scroll、focus 行为与来源标签归一化；`src/assets/styles/app.css` 中 `[data-personal-showcase]` 的局部纸张色阶与组件状态令牌覆盖（`background-color`、`color`、`border-color` 与 `--ring`、`--foreground`、`--muted-foreground`、`--border`、`--un-default-border-color` 的浅色/深色取值）。书架数据、几何、内容、来源数据和其余交互仍全部锁定。外层 `#library` 使用不透明纸张并遮盖背景，梅枝不能穿透。

依赖的全局令牌名字和取值保持原样。`--font-display` 在书架内显式回退到系统无衬线，不随全站标题字体变化。验收使用 `.oil-ui/lockzone/baseline` 的像素对比；工具若仍等待已删除的旧舞台，先把工具复制到临时目录再修正等待对象，不能修改锁定区来适配工具。

## 验证

页面、共享样式、路由或内容改动后运行 `bun run check`、`bun run build`，再按任务范围运行双语、微交互、回归、阅读质量和 Lighthouse 审计。需要真实交互时在桌面、移动、键盘和减少动态四类条件下验收，等待真实 DOM 状态。UI 改动的前后截图放仓库外；动效、时序或自动交互变化另附短录屏，同样只放仓库外；像素报告只放仓库外。`docs/interaction-matrix.md` 记录动作、停止条件和异常状态。`bun run docs:check` 校验文档链接、脚本引用、页面地址、工作流、显式 `any` 和上下文预算。
