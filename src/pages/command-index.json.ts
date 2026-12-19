import { labEntries } from '@/data/lab'
import { projects } from '@/data/projects'
import { withBasePath } from '@/i18n/site'

const categoryKeywords: Record<string, string> = {
  'Open Source': '开源 open source',
  Apps: '应用 apps',
  Featured: '精选 featured',
  'AI Agents': 'AI Agent 人工智能代理',
  Tools: '工具 tools',
  Learning: '学习 learning',
  Web3: 'Web3 区块链 blockchain',
  Contribution: '外部贡献 contribution',
  Hackathon: '黑客松 hackathon',
  Multimodal: '多模态 multimodal'
}

const repositoryUrl = (project: (typeof projects)[number]) =>
  project.links.find((link) => link.type === 'source' && link.href.startsWith('https://'))?.href

const projectIndex = projects.flatMap((project) => {
  const url = repositoryUrl(project)
  if (!url) return []

  return [
    {
      kind: 'project' as const,
      title: project.title,
      titleEn: project.title,
      keywords: [
        project.title,
        project.repository,
        project.source,
        ...project.categories.flatMap((category) => [
          category,
          categoryKeywords[category] ?? category
        ])
      ].join(' '),
      url
    }
  ]
})

const labIndex = labEntries.map((entry) => ({
  kind: 'lab' as const,
  title: entry.title,
  titleEn: entry.titleEn,
  keywords: [
    entry.title,
    entry.titleEn,
    entry.eyebrow,
    entry.eyebrowEn,
    entry.project,
    entry.slug,
    entry.source.split('/').at(-1),
    ...entry.technologies
  ].join(' '),
  url: withBasePath(`/lab/${entry.slug}`),
  urlEn: withBasePath(`/en/lab/${entry.slug}`)
}))

export const GET = () => {
  const entries = [...projectIndex, ...labIndex]
  return new Response(JSON.stringify(entries), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600'
    }
  })
}
