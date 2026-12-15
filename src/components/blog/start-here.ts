import type { SiteLocale } from '@/i18n/site'

export interface StartHereEntry {
  id: string
  whyRead: Record<SiteLocale, string>
}

export const startHereEntries: StartHereEntry[] = [
  {
    id: 'agent-durable-execution-step-idempotency',
    whyRead: {
      'zh-CN': 'Agent 中断后重试，怎样避免给用户退两次款？',
      'en-US': 'How can an agent retry after interruption without refunding a user twice?'
    }
  },
  {
    id: 'agent-review-evidence-independent-history',
    whyRead: {
      'zh-CN': '上下文压缩后，审查者还能看到原始证据吗？',
      'en-US': 'Can reviewers still see the original evidence after context compaction?'
    }
  },
  {
    id: 'kitaru-agent-regression-testing',
    whyRead: {
      'zh-CN': '怎样把一次线上故障变成可重复的测试？',
      'en-US': 'How can one production incident become a repeatable test?'
    }
  }
]
