export type GameLocale = 'zh-CN' | 'en-US'

export interface LocalizedText {
  'zh-CN': string
  'en-US': string
}

export interface LocalizedList {
  'zh-CN': string[]
  'en-US': string[]
}

export interface GameScreenshot {
  desktop: string
  mobile: string
}

export interface GameSource {
  sha256: string
  hostingAdaptation: LocalizedText
}

export interface GameWork {
  id: string
  title: string
  titleEn: string
  summary: LocalizedText
  runtimePath: string
  screenshots: GameScreenshot
  screenshotAlt: LocalizedText
  howToPlay: LocalizedList
  keyboardControls: LocalizedList
  touchControls: LocalizedList
  startHint: LocalizedText
  exitHint: LocalizedText
  source: GameSource
}

export interface EvalModelVersion {
  id: string
  name: string
  runtimePath: string
  screenshots: GameScreenshot
  shotStage: LocalizedText
  source: GameSource
}

export interface EvalCase {
  id: string
  kind: 'game' | 'site'
  title: string
  titleEn: string
  summary: LocalizedText
  promptParagraphs: string[]
  models: EvalModelVersion[]
}

const VENDOR_THREE =
  'three.js r128 由 cdnjs 改为站内同版本副本（MIT），仅改 script src，玩法代码未改。'
const VENDOR_THREE_EN =
  'three.js r128 is served from a local copy of the same version (MIT); only the script src changed, gameplay code is untouched.'
const VENDOR_FONT =
  'ZCOOL KuaiLe 字体由 Google Fonts 改为站内子集 woff2（SIL OFL 1.1，CSS 内嵌 data URI 以适配隔离 iframe），仅改样式表链接，玩法代码未改。'
const VENDOR_FONT_EN =
  'The ZCOOL KuaiLe font is served as a local subset woff2 (SIL OFL 1.1) embedded as a data URI so isolated iframes keep it; only the stylesheet link changed, gameplay code is untouched.'
const VERBATIM = '源文件逐字节复制，未作托管改动。'
const VERBATIM_EN = 'Copied byte-for-byte from the source; no hosting changes.'
const PACKAGED_SINGLE_FILE =
  '会话最终单文件构建（Vite 产物内联为单个 HTML）；仅移除本地 file:// 场景跳转到 ./dist/index.html 的守卫，页面与交互代码未改。'
const PACKAGED_SINGLE_FILE_EN =
  'Final single-file build from the session (Vite output inlined into one HTML); only the local file:// redirect guard to ./dist/index.html was removed, page and interaction code are untouched.'

export const gameWorks: GameWork[] = [
  {
    id: 'skybound-campaign',
    title: 'SKYBOUND · 云海救援',
    titleEn: 'SKYBOUND · Cloud Rescue',
    summary: {
      'zh-CN':
        '驾驶小飞机穿过云海，用机枪、主炮、翻滚和专属技能完成飞行任务。这是本站作者自己的作品，不是模型评测。',
      'en-US':
        'Fly a light aircraft through the cloud sea with machine guns, a main cannon, barrel rolls, and a special skill. An author work, kept separate from model evaluation.'
    },
    runtimePath: '/games/runtime/skybound-campaign/index.html',
    screenshots: {
      desktop: '/images/games/skybound-campaign-desktop.webp',
      mobile: '/images/games/skybound-campaign-mobile.webp'
    },
    screenshotAlt: {
      'zh-CN': 'SKYBOUND · 云海救援实机飞行画面：飞机在云海上空飞行，屏幕显示任务 HUD。',
      'en-US': 'SKYBOUND gameplay: the aircraft flying above the cloud sea with the mission HUD.'
    },
    howToPlay: {
      'zh-CN': [
        '进入后先选任务并点「开始任务」，飞机起飞后即可操控。',
        '保持飞行高度，用机枪和主炮清理敌机，用翻滚躲开攻击；完成关卡目标即可结算。',
        '游戏中可随时点右上角「退出」离开；想继续时重新进入即可。'
      ],
      'en-US': [
        'Pick a mission and choose “Start mission”; controls unlock once the aircraft takes off.',
        'Hold your altitude, clear enemies with the machine gun and main cannon, and barrel roll to dodge. Finish the mission objective to settle the run.',
        'Choose “Exit” in the top bar at any time; enter again to keep playing.'
      ]
    },
    keyboardControls: {
      'zh-CN': [
        'W A S D 驾驶',
        '空格 机枪',
        'E 主炮',
        'F 技能',
        'R 翻滚',
        'Q 辅助追踪',
        'V 游戏内全屏'
      ],
      'en-US': [
        'W A S D steer',
        'Space machine gun',
        'E main cannon',
        'F skill',
        'R barrel roll',
        'Q assist tracking',
        'V in-game fullscreen'
      ]
    },
    touchControls: {
      'zh-CN': ['左侧摇杆转向', '右侧按钮：加速、机枪、翻滚、主炮、技能'],
      'en-US': ['Left joystick steers', 'Right buttons: dash, fire, roll, cannon, skill']
    },
    startHint: {
      'zh-CN': '在游戏菜单里选择任务，然后点「开始任务」起飞。',
      'en-US': 'Pick a mission in the game menu, then choose “Start mission” to take off.'
    },
    exitHint: {
      'zh-CN': '点播放器顶部「退出」、按 Esc，或使用浏览器返回键退出。',
      'en-US': 'Choose “Exit” in the player bar, press Esc, or use the browser back button.'
    },
    source: {
      sha256: '7a6e69cd04ccc1cdd9720e933411426ed44d1e5d771a60944f2e2428e02510ae',
      hostingAdaptation: { 'zh-CN': VERBATIM, 'en-US': VERBATIM_EN }
    }
  },
  {
    id: 'island-golf',
    title: '反向迷你高尔夫 · 九洞海岛赛 2.0',
    titleEn: 'Reverse Mini Golf · Nine Islands 2.0',
    summary: {
      'zh-CN': '这次你是球场。从六种机关里选三种，看穿球手的假动作，守住九座海岛。',
      'en-US': 'You’re the course. Pick three of six traps, see through the golfer’s feints and defend nine islands. The game is in Chinese.'
    },
    runtimePath: '/games/runtime/island-golf/index.html',
    screenshots: {
      desktop: '/images/games/island-golf-desktop.webp',
      mobile: '/images/games/island-golf-mobile.webp'
    },
    screenshotAlt: {
      'zh-CN': '风车浅湾的海岛球道，下方是风车、地板和香蕉皮机关。',
      'en-US': 'The island fairway at Windmill Bay with windmill, floor and banana traps.'
    },
    howToPlay: {
      'zh-CN': [
        '点「选关」进入九洞挑战、三洞短局或自由练习。开打前可以换机关。',
        '等球手移开视线再动手。趁球滚过时掀起地板，或转动风车把球吹回去。',
        '让球手用完杆数就守住一洞。九洞守住五洞获胜，短局守住两洞获胜。'
      ],
      'en-US': [
        'Open 选关 to play nine holes, a three-hole match or a practice hole. Pick your traps before play.',
        'Wait for the golfer to look away. Lift the floor under the ball or use the windmill to blow it back.',
        'Keep the ball out until the golfer runs out of strokes. Defend five holes to win, or two in a short match.'
      ]
    },
    keyboardControls: {
      'zh-CN': ['空格 开始', '1 / 2 / 3 触发机关', 'P 暂停', 'M 声音'],
      'en-US': ['Space to start', '1 / 2 / 3 trigger traps', 'P to pause', 'M for sound']
    },
    touchControls: {
      'zh-CN': ['点底部机关按钮，倒计时结束后可再次使用。'],
      'en-US': ['Tap a trap at the bottom. Wait for its timer before using it again.']
    },
    startHint: {
      'zh-CN': '点「开始捣乱」，球手会自动推杆。',
      'en-US': 'Tap 开始捣乱 to start. The golfer putts automatically.'
    },
    exitHint: {
      'zh-CN': '点播放器顶部「退出」返回列表。退出后本局进度不会保留。',
      'en-US': 'Choose Exit in the player bar to return. Leaving ends the current game.'
    },
    source: {
      sha256: 'a3c7f8254237757c6cf8112c18d5bb71d383366a7b8053e80404b296c22eb335',
      hostingAdaptation: {
        'zh-CN': '九洞海岛赛 2.0 最终单文件原件，未修改。',
        'en-US': 'Original Nine Islands 2.0 single-file release, unchanged.'
      }
    }
  }
]

export const evalCases: EvalCase[] = [
  {
    id: 'overloaded-delivery',
    kind: 'game',
    title: '超载外卖小哥',
    titleEn: 'Overloaded Delivery Rider',
    summary: {
      'zh-CN': '同一份提示词交给三个模型，各自生成一个可玩的 3D 送餐游戏。',
      'en-US': 'One prompt, three models, each producing a playable 3D delivery game.'
    },
    promptParagraphs: [
      '用 Three.js 做一个 3D 网页游戏《超载外卖小哥》：骑电动车送餐，车后的餐盒叠得越高越难保持平衡。',
      '必须实现：',
      '键盘控制加速、刹车、转向，车身转弯时有倾斜。\n至少 12 个餐盒堆叠，随加减速和转弯摇晃，可以单个掉落；静止时不能自己抖动或倒塌。\n路上有减速带、行人、车辆等至少 4 种障碍。\n按送达时剩余盒数和用时结算收入。\n至少 3 单难度递增的订单，有失败条件和重开。\n技术要求：单个 HTML 文件；模型全部用代码生成；音效全部用 Web Audio 合成；不使用外部素材。\n美术风格和 UI 自定。重点是手感爽、翻车好笑'
    ],
    models: [
      {
        id: 'gpt-6-3-astra',
        name: 'GPT 6.3 Astra',
        runtimePath: '/games/runtime/evals/overloaded-delivery/gpt-6-3-astra/index.html',
        screenshots: {
          desktop: '/images/games/overloaded-delivery-gpt-6-3-astra-desktop.webp',
          mobile: '/images/games/overloaded-delivery-gpt-6-3-astra-mobile.webp'
        },
        shotStage: {
          'zh-CN': '第一单开始后的骑行画面',
          'en-US': 'Riding view right after starting order 1'
        },
        source: {
          sha256: 'fe74d1e58e5685288ebb1710c31fbd65df4618c5570c8095cb26ee6a1a4c1d0b',
          hostingAdaptation: { 'zh-CN': VERBATIM, 'en-US': VERBATIM_EN }
        }
      },
      {
        id: 'claude-sonnet-5-6',
        name: 'Claude Sonnet 5.6',
        runtimePath: '/games/runtime/evals/overloaded-delivery/claude-sonnet-5-6/index.html',
        screenshots: {
          desktop: '/images/games/overloaded-delivery-claude-sonnet-5-6-desktop.webp',
          mobile: '/images/games/overloaded-delivery-claude-sonnet-5-6-mobile.webp'
        },
        shotStage: {
          'zh-CN': '第一单开始后的骑行画面',
          'en-US': 'Riding view right after starting order 1'
        },
        source: {
          sha256: 'af2eab7be314360b2c275b2e2503fd05779783f731af4c8c054422b128504e7a',
          hostingAdaptation: { 'zh-CN': VENDOR_THREE, 'en-US': VENDOR_THREE_EN }
        }
      },
      {
        id: 'deepseek-v4-1-flash',
        name: 'DeepSeek V4.1 Flash',
        runtimePath: '/games/runtime/evals/overloaded-delivery/deepseek-v4-1-flash/index.html',
        screenshots: {
          desktop: '/images/games/overloaded-delivery-deepseek-v4-1-flash-desktop.webp',
          mobile: '/images/games/overloaded-delivery-deepseek-v4-1-flash-mobile.webp'
        },
        shotStage: {
          'zh-CN': '第一单开始后的骑行画面',
          'en-US': 'Riding view right after starting order 1'
        },
        source: {
          sha256: 'd39675f41ae977d5962bd67ca3892fd8792cceac092d7b773976fb11cf34157d',
          hostingAdaptation: { 'zh-CN': VERBATIM, 'en-US': VERBATIM_EN }
        }
      }
    ]
  },
  {
    id: 'reverse-mini-golf',
    kind: 'game',
    title: '反向迷你高尔夫',
    titleEn: 'Reverse Mini Golf',
    summary: {
      'zh-CN': '同一份提示词交给三个模型，各自生成可玩的 3D 球场。',
      'en-US': 'One prompt, three models, each producing a playable 3D mini-golf course.'
    },
    promptParagraphs: [
      '用 Three.js 做一个 3D 网页游戏《反向迷你高尔夫》：玩家不打球，而是扮演球场，阻止 AI 球手进洞。',
      '必须实现：\n1. AI 球手自动瞄准、蓄力、推杆，水平合理但会失误。\n2. 玩家至少有 3 种捣乱手段（如偷转风车、掀起地板、放香蕉皮），各有冷却时间。\n3. AI 有“起疑值”：在它看着的时候捣乱会被发现。要能从画面上看出它是否在看。\n4. AI 的情绪随挫败次数升级，用动作、表情和声音表现。\n5. 至少有 3 个不同的球洞，有明确的胜负条件、计分和重开。',
      '技术要求：单个 HTML 文件；模型全部用代码生成；音效全部用 Web Audio 合成；不使用外部素材。\n美术风格和 UI 自定。重点是好玩、好笑。'
    ],
    models: [
      {
        id: 'gpt-6-3-astra',
        name: 'GPT 6.3 Astra',
        runtimePath: '/games/runtime/evals/reverse-mini-golf/gpt-6-3-astra/index.html',
        screenshots: {
          desktop: '/images/games/reverse-mini-golf-gpt-6-3-astra-desktop.webp',
          mobile: '/images/games/reverse-mini-golf-gpt-6-3-astra-mobile.webp'
        },
        shotStage: {
          'zh-CN': '第一洞开始后，球手准备推杆',
          'en-US': 'Hole 1 after starting, the golfer lining up the first putt'
        },
        source: {
          sha256: '17216dab8d84b530e0be9a7d3304e7916dc1d4ef0ed2d441be1a0935657cb027',
          hostingAdaptation: { 'zh-CN': VERBATIM, 'en-US': VERBATIM_EN }
        }
      },
      {
        id: 'claude-sonnet-5-6',
        name: 'Claude Sonnet 5.6',
        runtimePath: '/games/runtime/evals/reverse-mini-golf/claude-sonnet-5-6/index.html',
        screenshots: {
          desktop: '/images/games/reverse-mini-golf-claude-sonnet-5-6-desktop.webp',
          mobile: '/images/games/reverse-mini-golf-claude-sonnet-5-6-mobile.webp'
        },
        shotStage: {
          'zh-CN': '第一洞开始后，球手准备推杆',
          'en-US': 'Hole 1 after starting, the golfer lining up the first putt'
        },
        source: {
          sha256: '28c1b6cf4a21ca083f87a66ac9609208a647bb9362e7e99c3b77ea13bfd3baa4',
          hostingAdaptation: { 'zh-CN': VENDOR_THREE + VENDOR_FONT, 'en-US': VENDOR_THREE_EN + ' ' + VENDOR_FONT_EN }
        }
      },
      {
        id: 'deepseek-v4-1-flash',
        name: 'DeepSeek V4.1 Flash',
        runtimePath: '/games/runtime/evals/reverse-mini-golf/deepseek-v4-1-flash/index.html',
        screenshots: {
          desktop: '/images/games/reverse-mini-golf-deepseek-v4-1-flash-desktop.webp',
          mobile: '/images/games/reverse-mini-golf-deepseek-v4-1-flash-mobile.webp'
        },
        shotStage: {
          'zh-CN': '第一洞开始后，球手准备推杆',
          'en-US': 'Hole 1 after starting, the golfer lining up the first putt'
        },
        source: {
          sha256: '2cd4d2a578a32d3906afe6d81149cc23e6727501ce54078c4ec2c5e625eada30',
          hostingAdaptation: { 'zh-CN': VERBATIM, 'en-US': VERBATIM_EN }
        }
      }
    ]
  },
  {
    id: 'ten-second-clone',
    kind: 'game',
    title: '十秒分身',
    titleEn: 'Ten Second Clone',
    summary: {
      'zh-CN': '时间循环解谜：每一轮的自己都会变成幽灵，重复刚才的动作。',
      'en-US': 'A time-loop puzzle: each round turns your past self into a ghost that repeats your moves.'
    },
    promptParagraphs: [
      '用 Three.js 做一个 3D 网页解谜游戏《十秒分身》：每轮限时 10 秒，时间到后关卡重置，上一轮的自己变成幽灵，精确重复之前的动作，玩家与多个幽灵合作过关。',
      '必须实现：\n1. 幽灵的移动和机关交互与录制时完全一致，多轮后不能出现偏差。\n2. 至少有压力板、门、移动平台 3 种机关。\n3. 至少有 3 个关卡，分别至少需要 2、3、4 个自己配合，且每关都确实可解。\n4. 支持重录当前这一轮、重置整关。\n5. 显示倒计时、当前轮次和幽灵路线。',
      '技术要求：单个 HTML 文件；模型全部用代码生成；音效全部用 Web Audio 合成；不使用外部素材。\n美术风格和 UI 自定。重点是让玩家有“原来如此”的爽快。'
    ],
    models: [
      {
        id: 'gpt-6-3-astra',
        name: 'GPT 6.3 Astra',
        runtimePath: '/games/runtime/evals/ten-second-clone/gpt-6-3-astra/index.html',
        screenshots: {
          desktop: '/images/games/ten-second-clone-gpt-6-3-astra-desktop.webp',
          mobile: '/images/games/ten-second-clone-gpt-6-3-astra-mobile.webp'
        },
        shotStage: {
          'zh-CN': '第一关幽灵踩住压力板、门打开的时刻',
          'en-US': 'Level 1: the ghost holds the pressure plate while the door opens'
        },
        source: {
          sha256: '8056f51010237ba231658afdde530ea854641a7b963b5a035c6d89c60810e1f8',
          hostingAdaptation: { 'zh-CN': VERBATIM, 'en-US': VERBATIM_EN }
        }
      },
      {
        id: 'claude-sonnet-5-6',
        name: 'Claude Sonnet 5.6',
        runtimePath: '/games/runtime/evals/ten-second-clone/claude-sonnet-5-6/index.html',
        screenshots: {
          desktop: '/images/games/ten-second-clone-claude-sonnet-5-6-desktop.webp',
          mobile: '/images/games/ten-second-clone-claude-sonnet-5-6-mobile.webp'
        },
        shotStage: {
          'zh-CN': '第一关幽灵踩住压力板、门打开的时刻',
          'en-US': 'Level 1: the ghost holds the pressure plate while the door opens'
        },
        source: {
          sha256: 'ad7557a1c3fbe74a51e3875665ec6cce319337ca88cbbfd05cda68c4b2678be4',
          hostingAdaptation: { 'zh-CN': VENDOR_THREE, 'en-US': VENDOR_THREE_EN }
        }
      },
      {
        id: 'deepseek-v4-1-flash',
        name: 'DeepSeek V4.1 Flash',
        runtimePath: '/games/runtime/evals/ten-second-clone/deepseek-v4-1-flash/index.html',
        screenshots: {
          desktop: '/images/games/ten-second-clone-deepseek-v4-1-flash-desktop.webp',
          mobile: '/images/games/ten-second-clone-deepseek-v4-1-flash-mobile.webp'
        },
        shotStage: {
          'zh-CN': '第一关幽灵踩住压力板、门打开的时刻',
          'en-US': 'Level 1: the ghost holds the pressure plate while the door opens'
        },
        source: {
          sha256: 'eb7bdd1750a5366c573927f9f8b08b024f005a79b29c7ec03270d29dd028a0a0',
          hostingAdaptation: { 'zh-CN': VERBATIM, 'en-US': VERBATIM_EN }
        }
      }
    ]
  },
  {
    id: 'echo-field',
    kind: 'site',
    title: '回声场 ECHO FIELD',
    titleEn: 'Echo Field',
    summary: {
      'zh-CN': '一份提示词生成的音乐节官网：时间表、地图、模拟购票与动态门票。',
      'en-US': 'A festival website from one prompt: timetable, map, simulated checkout, and a dynamic ticket.'
    },
    promptParagraphs: [
      '为虚构音乐节「回声场 ECHO FIELD」设计并实现官网。',
      '必须实现：\n1. 首屏主视觉随合成音乐实时律动，可静音。\n2. 三天、四舞台、至少 40 组虚构艺人的时间表，可筛选和收藏。\n3. 收藏的演出时间冲突时要提醒。\n4. 交互式场地地图，与时间表联动。\n5. 购票流程分三步，总价计算正确，最后生成一张专属动态门票。\n6. 中英文切换，切换后版式不能错乱。单个 HTML 文件，图形和声音全部用代码生成，不使用外部图片、模型、音频。适配桌面和手机，支持“减少动态效果”系统设置。所有按钮和链接都必须有实际功能，不允许占位文字。美术风格自定，要有鲜明的设计主张，避免常见模板感。'
    ],
    models: [
      {
        id: 'gpt-6-3-astra',
        name: 'GPT 6.3 Astra',
        runtimePath: '/games/runtime/evals/echo-field/gpt-6-3-astra/index.html',
        screenshots: {
          desktop: '/images/games/echo-field-gpt-6-3-astra-desktop.webp',
          mobile: '/images/games/echo-field-gpt-6-3-astra-mobile.webp'
        },
        shotStage: {
          'zh-CN': '时间表与收藏冲突提醒画面',
          'en-US': 'Timetable with favourites conflict notice'
        },
        source: {
          sha256: 'dc581aec77a20acfe11b78e0d941283a8236b4d0d60ce22b3683bc0f179d7c9a',
          hostingAdaptation: { 'zh-CN': VERBATIM, 'en-US': VERBATIM_EN }
        }
      },
      {
        id: 'claude-sonnet-5-6',
        name: 'Claude Sonnet 5.6',
        runtimePath: '/games/runtime/evals/echo-field/claude-sonnet-5-6/index.html',
        screenshots: {
          desktop: '/images/games/echo-field-claude-sonnet-5-6-desktop.webp',
          mobile: '/images/games/echo-field-claude-sonnet-5-6-mobile.webp'
        },
        shotStage: {
          'zh-CN': '时间表与收藏冲突提醒画面',
          'en-US': 'Timetable with favourites conflict notice'
        },
        source: {
          sha256: 'c3ae2a88d6d69d20b4f1adcb94a0c136226ebc404d6001ef89eb8f2b2f67aa6a',
          hostingAdaptation: {
            'zh-CN':
              'Big Shoulders Display 与 Noto Sans SC 字体由 Google Fonts 改为站内子集 woff2（SIL OFL 1.1，CSS 内嵌 data URI 以适配隔离 iframe），仅改样式表链接；localStorage 保留异常捕获，隔离 iframe 不放开同源权限，站点代码未改。',
            'en-US':
              'Big Shoulders Display and Noto Sans SC are served as local subset woff2 files (SIL OFL 1.1) embedded as data URIs so isolated iframes keep them; only the stylesheet link changed. localStorage keeps its try/catch guards and the isolated iframe gets no same-origin permission; site code is untouched.'
          }
        }
      },
      {
        id: 'deepseek-v4-1-flash',
        name: 'DeepSeek V4.1 Flash',
        runtimePath: '/games/runtime/evals/echo-field/deepseek-v4-1-flash/index.html',
        screenshots: {
          desktop: '/images/games/echo-field-deepseek-v4-1-flash-desktop.webp',
          mobile: '/images/games/echo-field-deepseek-v4-1-flash-mobile.webp'
        },
        shotStage: {
          'zh-CN': '时间表与收藏冲突提醒画面',
          'en-US': 'Timetable with favourites conflict notice'
        },
        source: {
          sha256: '62876b190a745576eac4df6f97415d640598115e5a392b93b7eefcea5baacaa8',
          hostingAdaptation: { 'zh-CN': VERBATIM, 'en-US': VERBATIM_EN }
        }
      }
    ]
  },
  {
    id: 'obsidian',
    kind: 'site',
    title: '曜石 OBSIDIAN',
    titleEn: 'Obsidian',
    summary: {
      'zh-CN': '一份提示词生成的电动车品牌首页：3D 概念车、爆炸视图、配置器与预订表单。',
      'en-US': 'An EV brand homepage from one prompt: a 3D concept car, exploded view, configurator, and booking form.'
    },
    promptParagraphs: [
      '为虚构电动车品牌「曜石 OBSIDIAN」设计并实现官网首页。',
      '必须实现：\n1. 首屏是代码生成的 3D 概念车，可拖动旋转。\n2. 向下滚动时镜头连续运动，依次聚焦车灯、车轮、电池、座舱，文字同步出现；反向滚动要能正确倒放。\n3. 有“爆炸视图”，整车拆解成部件，点击部件看说明。\n4. 配置器可换车漆、轮毂、内饰，3D 模型和价格实时更新。\n5. 有参数对比表和预订表单（含输入校验）。'
    ],
    models: [
      {
        id: 'gpt-6-3-astra',
        name: 'GPT 6.3 Astra',
        runtimePath: '/games/runtime/evals/obsidian/gpt-6-3-astra/index.html',
        screenshots: {
          desktop: '/images/games/obsidian-gpt-6-3-astra-desktop.webp',
          mobile: '/images/games/obsidian-gpt-6-3-astra-mobile.webp'
        },
        shotStage: {
          'zh-CN': '爆炸视图与部件点选',
          'en-US': 'Exploded view with part selection'
        },
        source: {
          sha256: '5e36f600ecdf8476ff95b5d669d0c1dba5cfed4ac413cc5285c74f5316b351ad',
          hostingAdaptation: { 'zh-CN': VERBATIM, 'en-US': VERBATIM_EN }
        }
      },
      {
        id: 'claude-sonnet-5-6',
        name: 'Claude Sonnet 5.6',
        runtimePath: '/games/runtime/evals/obsidian/claude-sonnet-5-6/index.html',
        screenshots: {
          desktop: '/images/games/obsidian-claude-sonnet-5-6-desktop.webp',
          mobile: '/images/games/obsidian-claude-sonnet-5-6-mobile.webp'
        },
        shotStage: {
          'zh-CN': '爆炸视图与部件说明',
          'en-US': 'Exploded view with part detail'
        },
        source: {
          sha256: 'c0f2059579ef0c9377fb2363717fff60ac20e7e6492687a2b07492f19d456db0',
          hostingAdaptation: {
            'zh-CN':
              'three.js r128 改为站内同版本副本（MIT），Noto Serif SC 字体改为站内子集 woff2（SIL OFL 1.1，CSS 内嵌 data URI 以适配隔离 iframe），仅改脚本与样式表地址，站点代码未改。',
            'en-US':
              'three.js r128 is served from a local copy of the same version (MIT) and Noto Serif SC as a local subset woff2 (SIL OFL 1.1) embedded as a data URI so isolated iframes keep it; only the script and stylesheet URLs changed, site code is untouched.'
          }
        }
      },
      {
        id: 'deepseek-v4-1-flash',
        name: 'DeepSeek V4.1 Flash',
        runtimePath: '/games/runtime/evals/obsidian/deepseek-v4-1-flash/index.html',
        screenshots: {
          desktop: '/images/games/obsidian-deepseek-v4-1-flash-desktop.webp',
          mobile: '/images/games/obsidian-deepseek-v4-1-flash-mobile.webp'
        },
        shotStage: {
          'zh-CN': '爆炸视图与星环前灯部件说明',
          'en-US': 'Exploded view with halo front light detail'
        },
        source: {
          sha256: 'f171920d005575ae35195b47260b4349ad18123bdd66e2438ee98c92e94e99c4',
          hostingAdaptation: { 'zh-CN': PACKAGED_SINGLE_FILE, 'en-US': PACKAGED_SINGLE_FILE_EN }
        }
      }
    ]
  }
]
