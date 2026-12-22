export type NowLocale = 'zh-CN' | 'en-US'

type LocalizedText = Record<NowLocale, string>

export interface NowTimelineLink {
  href: LocalizedText
  label: LocalizedText
  external?: boolean
}

export interface NowTimelineEntry {
  date: string
  title: LocalizedText
  description: LocalizedText
  links: NowTimelineLink[]
}

export const nowUpdatedAt = '2026-12-22'

export const nowTimeline: NowTimelineEntry[] = [
  {
    date: '2026-12-22',
    title: {
      'zh-CN': '完成站点清理、统一图标与 Tripo 3D 接入',
      'en-US': 'Finished site cleanup, unified icons, and Tripo 3D integration'
    },
    description: {
      'zh-CN':
        '本站发布三项更新：清理并统一站点体验、把全站图标换成同一套手绘细线图标、把 Tripo 的 3D 资产接进房间与作品体验。',
      'en-US':
        'Three site releases landed: a cleanup and consistency pass, one hand-drawn icon system across the site, and Tripo 3D assets connected to the room and project experiences.'
    },
    links: [
      {
        href: { 'zh-CN': '/work', 'en-US': '/en/work' },
        label: { 'zh-CN': '查看作品', 'en-US': 'View work' }
      },
      {
        href: { 'zh-CN': '/room', 'en-US': '/en/room' },
        label: { 'zh-CN': '进入房间', 'en-US': 'Enter the room' }
      }
    ]
  },
  {
    date: '2026-12-15',
    title: {
      'zh-CN': '把作品与写作接进一本可交互的书',
      'en-US': 'Connected the portfolio and writing archive through an interactive book'
    },
    description: {
      'zh-CN': '首页书架现在能打开作品与写作档案，访客可以从同一个入口继续浏览，也可以直接翻到常读的一本书。',
      'en-US':
        'The home shelf now opens the portfolio and writing archive, so visitors can keep exploring from one place or go straight to a favorite book.'
    },
    links: [
      {
        href: { 'zh-CN': '/#favorite-book-title', 'en-US': '/en#favorite-book-title' },
        label: { 'zh-CN': '读书书架', 'en-US': 'Reading shelf' }
      },
      {
        href: { 'zh-CN': '/work', 'en-US': '/en/work' },
        label: { 'zh-CN': '查看作品', 'en-US': 'View work' }
      },
      {
        href: { 'zh-CN': '/writing', 'en-US': '/en/writing' },
        label: { 'zh-CN': '查看写作', 'en-US': 'View writing' }
      }
    ]
  },
  {
    date: '2026-12-14',
    title: {
      'zh-CN': '重做作品中心，补齐发布检查',
      'en-US': 'Rebuilt the work center and tightened release checks'
    },
    description: {
      'zh-CN':
        '作品页按精选与完整档案组织，中英文同步，并把内容、链接、可访问性和性能检查纳入发布流程。',
      'en-US':
        'The work pages now separate selected projects from the full archive, with matching Chinese and English layouts and release checks for content, links, accessibility, and performance.'
    },
    links: [
      {
        href: { 'zh-CN': '/work', 'en-US': '/en/work' },
        label: { 'zh-CN': '浏览作品中心', 'en-US': 'Browse the work center' }
      }
    ]
  },
  {
    date: '2026-09-29',
    title: {
      'zh-CN': '写下 Agent 中途改需求时会发生什么',
      'en-US': 'Wrote about what happens when an agent changes direction mid-task'
    },
    description: {
      'zh-CN': '这篇笔记讨论即时转向、抢占与可恢复工具调用，重点是怎样让新指令进入正在执行的任务。',
      'en-US':
        'This note covers instant steering, preemption, and recoverable tool calls, with a focus on how new instructions enter a running task.'
    },
    links: [
      {
        href: {
          'zh-CN': '/blog/agent-instant-steering-preemption-recoverable-tools',
          'en-US': '/blog/agent-instant-steering-preemption-recoverable-tools-en'
        },
        label: { 'zh-CN': '阅读文章', 'en-US': 'Read the article' }
      }
    ]
  },
  {
    date: '2026-09-28',
    title: {
      'zh-CN': '把审查证据从压缩后的上下文中分开',
      'en-US': 'Separated review evidence from compacted agent context'
    },
    description: {
      'zh-CN':
        '主 Agent 压缩上下文后，原始审查证据仍要独立保存。文章记录了这样做的原因和保留边界。',
      'en-US':
        'The note explains why original review evidence should remain available after the main agent compacts its context.'
    },
    links: [
      {
        href: {
          'zh-CN': '/blog/agent-review-evidence-independent-history',
          'en-US': '/blog/agent-review-evidence-independent-history-en'
        },
        label: { 'zh-CN': '阅读文章', 'en-US': 'Read the article' }
      }
    ]
  },
  {
    date: '2026-09-23',
    title: {
      'zh-CN': '整理 Agent 日志、Trace 与 OpenTelemetry',
      'en-US': 'Organized agent logs, traces, and OpenTelemetry'
    },
    description: {
      'zh-CN': '从“有日志但查不清”出发，梳理 Trace、Span 与一次 Agent 执行之间的关系。',
      'en-US':
        'Starting from the problem of having logs but still being unable to debug a run, this note maps traces and spans to agent execution.'
    },
    links: [
      {
        href: {
          'zh-CN': '/blog/agent-observability-trace-span-opentelemetry',
          'en-US': '/blog/agent-observability-trace-span-opentelemetry-en'
        },
        label: { 'zh-CN': '阅读文章', 'en-US': 'Read the article' }
      }
    ]
  },
  {
    date: '2026-09-20',
    title: {
      'zh-CN': '更新项目、阅读与聆听近况',
      'en-US': 'Updated projects, reading, and listening'
    },
    description: {
      'zh-CN':
        '继续推进 Glassbox、Lora Skills 与 Zhihu Threads。工作之外在读《Designing Data-Intensive Applications》，循环 Tame Impala 的《Currents》。',
      'en-US':
        "Continued work on Glassbox, Lora Skills, and Zhihu Threads. I was reading Designing Data-Intensive Applications and had Tame Impala's Currents on repeat."
    },
    links: [
      {
        href: { 'zh-CN': '/work', 'en-US': '/en/work' },
        label: { 'zh-CN': '查看项目', 'en-US': 'View projects' }
      },
      {
        href: {
          'zh-CN': '/projects/zhihu-threads',
          'en-US': '/en/projects/zhihu-threads'
        },
        label: { 'zh-CN': 'Zhihu Threads', 'en-US': 'Zhihu Threads' }
      }
    ]
  },
  {
    date: '2026-09-08',
    title: {
      'zh-CN': '更新 Zhihu Threads',
      'en-US': 'Updated Zhihu Threads'
    },
    description: {
      'zh-CN': '继续把知乎回答与专栏摘录整理成带来源的学习线，并接上追问、自测和导出。',
      'en-US':
        'Continued turning sourced Zhihu answers and columns into learning paths with follow-up questions, self-tests, and export.'
    },
    links: [
      {
        href: {
          'zh-CN': 'https://github.com/lora-sys/zhihu-threads',
          'en-US': 'https://github.com/lora-sys/zhihu-threads'
        },
        label: { 'zh-CN': '查看仓库', 'en-US': 'View repository' },
        external: true
      }
    ]
  },
  {
    date: '2026-08-18',
    title: {
      'zh-CN': 'nad-agent 多账户支持合并',
      'en-US': 'Merged multi-account support for nad-agent'
    },
    description: {
      'zh-CN': '向 portdeveloper/nad-agent 提交的多账户支持 PR #49 已合并，对应 issue #12。',
      'en-US':
        'Pull request #49, which adds multi-account support for issue #12 in portdeveloper/nad-agent, was merged.'
    },
    links: [
      {
        href: {
          'zh-CN': 'https://github.com/portdeveloper/nad-agent/pull/49',
          'en-US': 'https://github.com/portdeveloper/nad-agent/pull/49'
        },
        label: { 'zh-CN': '查看 PR', 'en-US': 'View pull request' },
        external: true
      }
    ]
  },
  {
    date: '2026-07-20',
    title: {
      'zh-CN': 'Moss 协议适配器合并',
      'en-US': 'Merged a protocol adapter for Moss'
    },
    description: {
      'zh-CN': '向 nishuzumi/moss 提交的 PancakeSwap V3 单跳兑换适配器 PR #24 已合并。',
      'en-US':
        'Pull request #24, which adds a PancakeSwap V3 single-hop swap adapter to nishuzumi/moss, was merged.'
    },
    links: [
      {
        href: {
          'zh-CN': 'https://github.com/nishuzumi/moss/pull/24',
          'en-US': 'https://github.com/nishuzumi/moss/pull/24'
        },
        label: { 'zh-CN': '查看 PR', 'en-US': 'View pull request' },
        external: true
      }
    ]
  }
]

export const getNowTimeline = (): NowTimelineEntry[] =>
  [...nowTimeline].sort((a, b) => b.date.localeCompare(a.date))
