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

关于、简历与记录页的操作行共用一套 44px 纸面 pill：`inner-pages.css` 统一 `.about-actions`、`.resume-actions`、`.record-actions` 与 `.resume-note > a`，`ResumePreview` 的阅读/预览控件保持同尺寸与同圆角；页面不再各自定义第二套小按钮。承担文字含义的橘色链接与序号统一使用 `--field-amber-text`（实验来源、近况时间线、X-Ray 来源、评测序号、贡献记录），不在主题表面硬编码 `#b23a2a`。搜索高亮使用 `--field-amber` 淡底，不使用浏览器默认纯黄。

主要触控控件的最小热区为 44px：页头工具、文章目录滑条与抽屉条目、返回顶部、筛选 chip、首页操作、项目卡操作、主题快捷导航、触感反馈、氛围时段按钮、地图缩放（粗指针/窄屏）与分页。正文内联链接保持行内。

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

收藏区同时提供 `#library` 与 `#collection` 两个原生锚点：`#library` 是真实 section，`#collection` 是它内部的零高度 alias，两者共用同一滚动位置；`html` 的 `scroll-padding-top: 6.5rem` 与两个锚点的 `scroll-margin-top: 5.5rem` 让标题停在固定页头下方。作品页大面板与房间场景在深色模式下使用深色表面与弱化画布；房间 3D 几何默认锁定，本轮按「3D 资产与房间实装」的 `/room` 锁定例外开放指定模型、材质、光照、取景与必要交互适配；写作页、书脊与档案色带用奶油、朱红和墨黑令牌。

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

2026-12 交互升级另经批准开放：`ArchiveShelf.astro` 的磁带外壳、纸标签、卷轴与边缘反光样式，拖动倾斜与边缘高光、松手惯性吸附、当前年份刻度同步，以及查看器打开时的抽出与退让状态；`PersonalShowcase.astro` 只在既有详情 sheet 打开/关闭时向书架派发事件，modal、滚动、焦点、内容与来源标签行为不变。书架数据、几何、图片与内容仍锁定。

依赖的全局令牌名字和取值保持原样。`--font-display` 在书架内显式回退到系统无衬线，不随全站标题字体变化。验收使用 `.oil-ui/lockzone/baseline` 的像素对比；工具若仍等待已删除的旧舞台，先把工具复制到临时目录再修正等待对象，不能修改锁定区来适配工具。

## 3D 资产与房间实装

本轮经批准开放 `/room` 的模型、材质、光照、取景与必要交互适配（`/room` 锁定例外）；2026-12 交互升级在同一范围内批准了首页 Lora Lab 到 `/room` 的 CRT 过场、返回进度与焦点恢复，`/room` 场景上由原图裁切叠加的 Mochi 局部反应层，以及文章标题过渡与图片灯箱展开/缩回。首屏分层滚动、文章排版、双页翻书与收藏数据保持不动。首页地图下方是 Lora Lab 分层滚动入口，不预载房间 GLB，也不初始化实时渲染器。
`/room` 首屏是一幅深夜工作室场景（`public/room/night-studio.webp`，由已批准的 A 概念图离线导出为 WebP）。中英文独立 `/room` 只对自身隐藏站点页头、页脚与花枝纸面，正常进站即全视口沉浸：桌面按比例 cover 铺满，窄屏或竖屏只平移场景且目录、离开、语言固定在视口安全区。台灯、Lora、Mochi、手稿、复古 CRT 与玻璃罩是覆盖实物本体的透明区域热点，不常驻圆点遮挡主体，悬停或聚焦时高亮并显示标签；首次有一次轻微发现提示，台灯、屏幕与玻璃罩带克制的局部光影呼吸，`prefers-reduced-motion` 下关闭。电脑打开真实项目的复古桌面，手稿读取真实 current-focus 笔记，玻璃罩只在点击时挂载并初始化下面的房间渲染器。

已实装资产：

| 资产 | 现状 | 处理 |
| --- | --- | --- |
| `public/room/night-studio.webp` | `/room` 首屏深夜工作室场景，1312×736，约 85 KB WebP；由已批准概念图离线导出，热区按画面百分比定位 | 作为首屏背景与视觉基准，不承载 3D；3D 仅在玻璃罩按需加载 |
| `public/room/atelier-crt.glb` | Tripo HD 3.5 + 2K PBR，导出 `01a2b264-3180-772a-9df7-58c90048b365`；19,044 三角面，272 KB，4 张 WebP（基础色/法线/ORM/冷青自发光），meshopt + 量化 | 替换旧 `computer.glb`；桌面位置 `(-1.97, 1.38, -1.62)`，底原点，正面 +X 经 `yaw` 朝桌面外 |
| `public/room/lora.glb` | 由双主体公仔拆分，19,700 三角面，280 KB，3 张 WebP | 独立热点、聚焦、气泡与动作 |
| `public/room/mochi.glb` | 由同一公仔拆分，8,986 三角面，127 KB，3 张 WebP | 独立热点、聚焦、气泡与动作 |
| `public/room/new-boy.glb` | 845 KB，8,412 三角面，带骨架；实际内容为木桌、笔记本与凳子，不是人物 | 下一批优先重生；本轮缩小并移至右前角，避免遮挡人物主景，交互保留 |
| `public/room/girl.glb` | 815 KB，8,412 三角面，Mixamo 67 节点，贴图合计约 64 KB；块面粗糙 | 下一批重生，参数沿用 HD 3.5 + PBR + 2K |
| `boy.glb` / `mai.glb` | 734 KB / 38,125 面；273 KB / 13,861 面 | 保留；`boy.glb` 贴图可后续压缩 |
| `robot`、`cat`、`sofa`、`tree`、`stool`、`rug`、`lamp-yellow` | 保留原样 | 保留；`lamp-yellow` 现有 `y=1.22` 略沉入桌面，记入下一批 |
| `public/room/phase2/*.glb`（13 个，约 911 KB） | 书架、书脊、玻璃盒、动漫卡、地图地标、Mochi 头/身、唱机底座/唱片/收纳箱、印章 | 保留；唱机必须保持唱片与唱针独立、播放事件驱动、展开真实 3D 与显式加载错误；Mochi 保持头身分离 |

房间实装契约：

- 模型底原点 `y=0`，正面朝 `+X`，由 `placements` 的 `yaw` 转向；世界单位下按最大展示尺寸缩放。
- 单件不超过 20,000 三角面、300 KB，贴图不超过 1024 px WebP；统一 `EXT_meshopt_compression` 与 `KHR_mesh_quantization`，沿用房间已有解码器，不新增 Draco 依赖。
- 桌面与脚底保留接触影；日间用定向暖侧光，夜间用左侧琥珀台灯、CRT 冷青自发光与冷青点光，背景退暗。
- 新增或调整资产不得移除已有相机操作、夜灯、热点、角色动作、小世界、返回、加载失败与重试；首页不预载房间 GLB。
- 下一批 Tripo 建议参数：HD v3.5、PBR、2048 贴图、GLB 导出（meshopt）；基础积分以 Tripo 账户任务页显示为准，本轮未新增生成任务。

## 首页 Lora Lab 分层滚动入口

入口沿用已有 Tripo `lora.glb`、`mochi.glb`、`atelier-crt.glb` 作为美术素材，在仓库外离线重新布景、打光并分层出图，不使用模型查看器截图，不新增生成任务，不复制外部参考站素材。木桌、工作室陈设、贴纸、书脊、便签与屏幕边框在离线舞台内程序化搭建。

- 图层（`public/room/lab/`）：`bg` 工作室背景、`mid` 木桌与 CRT（含深色屏幕边框）、`screen` 屏幕内工作室、`glow` 光晕（`mix-blend-mode: screen`）、`mask` CRT 屏幕开口遮罩、`fg` 前景 Lora、Mochi 与接触影。桌面 16:10，`bg`/`fg`/`screen` 1920×1200、`mid` 与遮罩 3840×2400；移动 4:5 独立构图，`bg`/`fg`/`screen` 960×1200、`mid` 与遮罩 1920×2400；日夜各一套。WebP 加小尺寸 PNG 遮罩，全部主题与断点合计约 1.2 MB，单一主题桌面约 0.44 MB、移动约 0.22 MB。
- 滚动：入口在自身轨道内 sticky（桌面 250vh、移动 185vh）。脚本只读取原生滚动位置并用 rAF 写入 CSS 变量，不拦截滚轮或触摸。前景以更快速度向左下移出；中景与遮罩绕 CRT 屏幕中心推进，屏幕内工作室从贴合屏幕的缩小画面长大到 1:1 露出；反向滚动原路复位，轨道结束后释放给下一节。
- 主题与降级：`html.dark` 显示夜景、否则显示日景，仅当前主题图层加载；默认标记只带日景 `src`，脚本按主题激活对应图层。无 JS 或 `prefers-reduced-motion: reduce` 时保留完整静帧与链接，轨道与滚动提示关闭。图片声明尺寸并使用 `loading="lazy"`；入口不含 canvas、不请求房间 GLB。
- 旧入口静态预览 `public/room/preview-*.webp` 已移除。

## 2026-12 交互升级

七项交互升级保持现有渲染与锁定区边界：首页分层滚动、文章版式、双页翻书、飞行模拟器与播放源不变。

- 工作室往返：`src/lib/studio-portal.ts` 在点击入口时把 CRT 屏幕可见区域扩成全视口暗场，屏幕光晕过渡到 `/room` 场景；离开时逆向缩回并恢复轨道进度与入口焦点。返回状态仅存在本标签 `sessionStorage`，以一次性 `go` 标记触发，直达、旧值与普通回首页都不改滚动。中英文 `/room` 头部内联脚本只在本次过场时抑制场景入场与根 View Transition 淡入。
- 手机阅读：文章右下角目录与回顶在 ≤767px 下默认收成 10px 侧边滑条，向下阅读与静止时不遮正文；向上轻滑、点滑条、键盘聚焦或展开目录时唤出，安全区由 `env(safe-area-inset-*)` 承担。目录当前项与阅读进度指示平滑过渡，正文宽度与排版不变。
- Mochi：`public/room/mochi/` 的 `body`/`head`/`ear-left`/`ear-right`/`tail` 五张透明 WebP 从已批准场景裁切（合计约 34 KB），叠加原创 SVG 眼睑、嘴与 Zzz；提供靠近耳动、目光跟随、点击抬头摇尾、连续摸打哈欠、闲置睡觉与开灯眯眼。没有肚皮与翻身分层素材，翻身未实现；界面不伪造该动作。醒着状态通过 `lorasys:mochi-awake` 在同一标签的 `/room` 与书架 3D Mochi 间同步。闲置入睡会写回未醒，计时与动画在离屏或后台暂停。书架上的「叫醒 Mochi」只负责唤醒并更新标签与状态，不打开详情弹窗。英文按钮文案与 `aria-label` 随语言和抽书状态正确切换。3D 书架由脚本创建的按钮使用限定在 `.shelf-mascot-3d` 内的 `:global` 样式，保持 32px 高，保留可见标签与键盘焦点。减少动态时抽书与唤醒直接落到终态。
- 磁带收藏柜：书架继续用轻量 CSS 3D，不引入新的 Three.js 材质或运行时；新增边面、背板、透明壳、纸标签与卷轴，拖动倾斜显示厚度与前后遮挡，边缘反光随拖动速度移动，松手按速度惯性吸附到整数年份，时间轴圆点连续跟随并高亮对应刻度。
- 文章过渡：沿用原生跨文档 View Transitions 给卡片与文章标题临时分配 `article-title` 过渡名，返回列表时按最近文章匹配卡片；到达文章时移除页头滑入动画，全局 `arrive` 也排除文章页，避免双重入场。正文不做滚动淡入或视差。灯箱从点击图片矩形展开，关闭时缩回原图；不支持 View Transitions 或关闭动画时即时切换。从 bfcache 返回文章时重新按页头位置同步回顶按钮与移动端收边状态。
- bfcache 与中断：工作室过场只在真正开始跳转时写入 `studio-enter` 或 `studio-return-go`。离开动画被前进或后退打断时取消，并且不再补跳。首页入口、文章控件、`/room` Mochi、书架 3D 与唱机在 `pagehide` 仅在非 `persisted` 时释放，`pageshow` 恢复时重新同步状态。唱机 embed 切换的 `aria-expanded` 跟随实际可见面板，文案跟随展开意图。悬停倾斜监听整个舞台，并在指针离开后回落。
- 我怎么做工具：首页三步讲 Glassbox 审查证据这一真实案例；操作记录与项目界面为明确标注的示意图（非真实运行日志、非截图），项目链接指向 `/work#Glassbox-Agent-Harness`，文章卡指向真实站内文章《主 Agent 压缩上下文后，审查证据为什么要独立保存》及延伸阅读《Agent 有日志还查不清？读懂 Trace、Span 与 OpenTelemetry》。
- 材质反馈：精选项目按前进/后退方向滑入；黑胶唱片转动由 Spotify 上报的 `position`/`duration` 锚定并在更新间插值，随转动移动一盏轨道高光并改变粗糙度，折叠海报徽章使用同一相位与随进度变化的斜向反光，唱针、暂停、切歌、加载/错误与播放源不变；抽书时相邻书脊轻斜回落；地图切换沿路线折线重描墨迹；标题/页脚手绘图标首次进入视口描线一次；主题切换以激活点（键盘取按钮中心）为圆心的圆形扩散；可按按钮以受力点为原点轻微下压并回弹。

## 验证

页面、共享样式、路由或内容改动后运行 `bun run check`、`bun run build`，再按任务范围运行双语、微交互、回归、阅读质量和 Lighthouse 审计。需要真实交互时在桌面、移动、键盘和减少动态四类条件下验收，等待真实 DOM 状态。UI 改动的前后截图放仓库外；动效、时序或自动交互变化另附短录屏，同样只放仓库外；像素报告只放仓库外。`docs/interaction-matrix.md` 记录动作、停止条件和异常状态。`bun run docs:check` 校验文档链接、脚本引用、页面地址、工作流、显式 `any` 和上下文预算。

## 体验模块（2026-12）

六项体验模块沿用墨黑、朱红、暖纸与留白。明信片暗房保留批准小样的深青黑与暖纸；热敏小票用暖纸与虚线撕口；X-Ray 用纸色面板与朱红标注；实验室沿用卡片纸面；时间与天气只在物件边缘叠柔光与投影；Rewind 用暖纸旋钮。模块位于 `src/components/experiences/`，逻辑在 `src/lib/experiences/`，样式局部隔离，不改锁定区。

## 游戏与模型评测（2026-12）

- 游戏列表 `/games`、`/en/games` 收录云海救援与九洞海岛赛。新作在 `src/data/games.ts` 的 `gameWorks` 登记双语标题、说明、操作、实机截图、运行路径和原件 SHA-256。`src/lib/games/catalog.ts` 生成页面与播放器目录；`src/lib/games/play-link.ts` 读写试玩地址；`player-state.ts` 与 `player-controller.ts` 管理播放器。首页、文章、翻书与既有入口保持原样。
- 九洞海岛赛 2.0 的独立入口为 `/games?play=island-golf` 和 `/en/games?play=island-golf`。两种语言共用中文原件，英文页解释中文按钮。隔离环境不提供跨局存档保证。选择九洞挑战、三洞短局或自由练习后仍需在游戏中开始；直达和刷新只恢复作品入口。模型评测的三份同题高尔夫与这款作者游戏分别存放。
- `/model-eval`、`/en/model-eval` 保留 5 道题、15 份模型成果和各自提示词。作者游戏不计分。网站案例使用「体验网站 / 全屏体验」。榜单沿用纸色底、细分隔线、等宽分数和朱红强调；窄屏把分项排到模型名下。点分题分数展开对应题目，选中该模型并移交焦点。切换模型时同步更新评分、观测记录、截图和播放器目标。
- 在 `src/data/benchmark.ts` 按题目与模型 ID 登记同轮测试的双语任务、操作结果、托管 HTML 的 SHA-256 前 12 位、加载毫秒数、手机控件短边范围和五项原始分。换版本需复测；没有结果就留空，条件不一致用 `excluded` 说明原因。日期使用同一批次的 `reviewDate`。`src/lib/games/benchmark.ts` 按需求、功能、视觉、交互、性能分别占 30%、25%、20%、15%、10% 计算：四个验收点各 1 分，按权重折合百分制。总榜仅收齐全部题目的模型，等权平均后保留一位小数，同分并列。具体抽测项见 `src/components/games/Benchmark.astro`。单次加载受网络影响，结果只覆盖列出的检查点。
- 接入模型：把 HTML 放到 `public/games/runtime/evals/<case-id>/<model-id>/index.html`，把桌面与手机 WebP 截图放到 `public/images/games/<case-id>-<model-id>-desktop.webp` 和 `-mobile.webp`，再在 `src/data/games.ts` 对应题目的 `models` 里登记 `id`、`name`、`runtimePath`、`screenshots`、`shotStage` 与 `source`（原产物 SHA-256 与托管适配说明）。组件和共用播放器无需改动；新题目同样只增加数据与资源。
- 共用播放器：`GamePlayer.astro` 只在点击后创建单个隔离 iframe（`sandbox="allow-scripts allow-pointer-lock allow-forms allow-downloads"`，不开放 `allow-same-origin`，隔离持久化与个人票面数据），并在同次手势请求 `.player-shell` 全屏；失败或被拒时保留可退出的站内满视口模式。退出、Esc、返回键与全屏退出都卸载 iframe、清空 `src`、恢复滚动位置与触发入口焦点；加载失败提供重试与返回。`pagehide` 只在非 bfcache 离开时释放控制器，返回后仍可继续游玩。顶部退出栏位于 iframe 外，不遮挡游戏 HUD；iframe 内滚动、触屏、表单与锚点不被拦截。
- 试玩链接：游戏列表唯一的启动入口是原生 `<a class="game-play">`，外观、位置与文案保持「全屏游玩」/`Play fullscreen`，`href` 指向对应语言与部署前缀的列表地址 `?play=<作品 id>`（如 `/games?play=skybound-campaign`、`/en/games?play=skybound-campaign`），不是整项链接，也不添加分享或复制控件。普通单击或 Enter 仍打开现有播放器并在当前列表页更新地址栏，保留语言前缀、部署前缀、其他查询参数与锚点；浏览器原生右键/长按菜单与修饰键、中键新标签行为不被拦截。复制或粘贴该 `href` 在新标签打开或刷新会直接打开同一作品的原有播放器，并保留游戏自身必要的开始手势。关闭、Esc 或浏览器后退会移除 `play` 参数、恢复焦点与滚动；浏览器前进恢复对应播放器。从外站直达后关闭只替换当前地址，不执行 `history.back()` 退到其他网站；未知 `play` 值回正常列表并清理参数，不拼接任意外部地址。模型评测不写入 `play` 参数，保持原有行为。
- 托管适配：`public/games/runtime/` 保存 17 份 HTML（2 份作者游戏与 15 份评测版本）。两份作者游戏、GPT 作品与除 Obsidian 外的 DeepSeek 作品为逐字节副本；Claude 版本只把 three.js r128（MIT）与 Google Fonts 子集字体（SIL OFL 1.1，CSS 内嵌 woff2 data URI 以适配隔离 iframe）改为站内文件，玩法代码未改；Obsidian 的 DeepSeek 版本使用会话最终单文件构建，仅移除本地 `file://` 场景跳转到 `./dist/index.html` 的守卫。截图来自真实运行，存于 `public/images/games/`。
- 校验与审计：`scripts/lib/seo-audit.mjs` 与 `scripts/audit-rendered-site.py` 把 `dist/games/runtime/**` 视为嵌入式应用而非站点页面；`BaseHead.astro` 的 `frame-src` 允许 `'self'`。`scripts/audit-release.mjs` 校验构建后的中英文游戏列表都输出带 `?play=<作品 id>` 的 `href`。`test/games-models.test.mjs` 覆盖 ID 关联、单模型夹具、缺失模型、模型切换、提示词归属、播放器状态机、退出清理、`?play=` 链接解析与 `playHref` 生成、直达恢复、子路径资源与运行时外链检查。
