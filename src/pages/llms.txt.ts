import type { APIRoute } from 'astro'
import type { CollectionEntry } from 'astro:content'

import { getBlogCollection, sortMDByDate } from 'astro-pure/server'
import { articleLanguage } from '@/utils/article-translations'
import { siteUrl } from '@/utils/seo'

const absolute = (path: string) => new URL(path, siteUrl).href.replace(/\/$/, '')

const corePages = [
  ['Home', '', 'Projects, writing, current work, and notes from Lora.'],
  ['About', 'about', 'Background, direction, and public work.'],
  ['Work', 'work', 'Featured projects and the full project archive.'],
  ['Writing', 'writing', 'Articles on AI agents, developer tools, and building in public.'],
  ['Now', 'now', 'Current focus and active experiments.'],
  ['Map', 'map', 'Interactive Xi’an and Kagoshima travel map with 3D landmarks.'],
  [
    'Lab',
    'lab',
    'Engineering experiments with questions, implementation notes, results, and source links.'
  ],
  ['Games', 'games', 'Author game works with real screenshots, controls, and an on-site fullscreen player.'],
  [
    'Model evaluation',
    'model-eval',
    'Prompt-based model results with real screenshots, copyable prompts, and on-site trials.'
  ],
  ['Contact', 'contact', 'Contact and social profiles.'],
  ['Résumé', 'resume', 'Experience, education, and public contributions.'],
  ['English home', 'en', 'English entry point.'],
  ['English about', 'en/about', 'English profile and background.'],
  ['English work', 'en/work', 'English project overview.'],
  ['English lab', 'en/lab', 'English engineering experiment index.'],
  ['English games', 'en/games', 'English games index with an on-site fullscreen player.'],
  [
    'English model evaluation',
    'en/model-eval',
    'English model evaluation index with screenshots, prompts, and trials.'
  ],
  ['English writing', 'en/writing', 'English writing index.'],
  ['English now', 'en/now', 'English current focus and focus timer.'],
  ['English map', 'en/map', 'English interactive travel map.'],
  ['English contact', 'en/contact', 'English contact routes.'],
  ['English résumé', 'en/resume', 'English experience and education.']
] as const

export const GET: APIRoute = async () => {
  const posts = (sortMDByDate(await getBlogCollection()) as CollectionEntry<'blog'>[]).filter(
    (post) => !post.data.draft
  )
  const lines = [
    '# Lora',
    '',
    '> Lora is an AI Agent developer and full-stack engineer. 个人网站，记录项目、技术写作、公开构建与正在进行的实验。',
    '',
    '## Core pages',
    '',
    ...corePages.map(
      ([title, path, description]) => `- [${title}](${absolute(path)}): ${description}`
    ),
    '',
    '## Writing',
    '',
    ...posts.map((post) => {
      const description = post.data.description.replace(/\s+/g, ' ').trim()
      const date = post.data.publishDate.toISOString().slice(0, 10)
      return `- [${post.data.title}](${absolute(`blog/${post.id}`)}): ${description} (${articleLanguage(post)}, ${date})`
    }),
    '',
    '## Feeds',
    '',
    `- [RSS](${absolute('rss.xml')}): Full article feed.`,
    `- [Full site brief](${absolute('llms-full.txt')}): Detailed identity, projects, writing, and contact facts.`,
    `- [Sitemap](${absolute('sitemap-index.xml')}): XML sitemap index.`,
    ''
  ]

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8'
    }
  })
}
