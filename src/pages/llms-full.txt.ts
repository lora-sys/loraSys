import type { APIRoute } from 'astro'
import type { CollectionEntry } from 'astro:content'
import { profile } from '@/data/profile'
import { homepageFeatured } from '@/data/project-curation'
import { projects } from '@/data/projects'
import { socialLinks } from '@/data/social'

import { getBlogCollection, sortMDByDate } from 'astro-pure/server'
import { articleLanguage } from '@/utils/article-translations'
import { siteRoot, siteUrl } from '@/utils/seo'

const absolute = (path: string) => new URL(path, siteUrl).href.replace(/\/$/, '')

export const GET: APIRoute = async () => {
  const posts = (sortMDByDate(await getBlogCollection()) as CollectionEntry<'blog'>[])
    .filter((post) => !post.data.draft)
    .slice(0, 12)
  const featured = homepageFeatured(projects)
  const lines = [
    '# Lora — full site brief',
    '',
    `> ${profile.summary.join(' ')}`,
    '',
    '## Identity',
    '',
    `- Name: ${profile.name}`,
    `- Role: AI Agent developer and full-stack engineer`,
    `- Site: ${siteRoot}`,
    `- Languages: Chinese and English`,
    '',
    '## Core pages',
    '',
    `- [Home](${absolute('')}): projects, writing, current work, and the interactive travel map.`,
    `- [About](${absolute('about')}): background, direction, public work, and travel map.`,
    `- [Work](${absolute('work')}): featured projects and the complete synchronized archive.`,
    `- [Writing](${absolute('writing')}): technical articles and build notes.`,
    `- [Now](${absolute('now')}): current focus, experiments, and focus timer.`,
    `- [Map](${absolute('map')}): Xi’an and Kagoshima with interactive 3D landmarks.`,
    `- [Lab](${absolute('lab')}): engineering experiments with evidence and limits.`,
    `- [Games](${absolute('games')}): author game works with real screenshots and an on-site fullscreen player.`,
    `- [Model evaluation](${absolute('model-eval')}): prompt-based model results with screenshots, copyable prompts, and on-site trials.`,
    `- [Contact](${absolute('contact')}): contact routes and social profiles.`,
    `- [Résumé](${absolute('resume')}): experience, education, and public contributions.`,
    '',
    '## Featured projects',
    '',
    ...featured.map((project) =>
      [
        `### ${project!.title}`,
        project!.description,
        `- Source: ${project!.source}`,
        `- Repository: ${project!.repository}`,
        `- Technologies: ${project!.technologies.join(', ')}`,
        `- Page: ${absolute(`work#${project!.repository}`)}`,
        ''
      ].join('\n')
    ),
    '## Recent writing',
    '',
    ...posts.map((post) => {
      const description = post.data.description.replace(/\s+/g, ' ').trim()
      const date = post.data.publishDate.toISOString().slice(0, 10)
      return `- [${post.data.title}](${absolute(`blog/${post.id}`)}): ${description} (${articleLanguage(post)}, ${date})`
    }),
    '',
    '## Contact and profiles',
    '',
    ...socialLinks.map((link) =>
      `- [${link.name}](${link.href}): ${link.description ?? ''}`.trim()
    ),
    '',
    '## Feeds',
    '',
    `- [RSS](${absolute('rss.xml')})`,
    `- [Sitemap](${absolute('sitemap-index.xml')})`,
    `- [LLM index](${absolute('llms.txt')})`,
    ''
  ]
  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' }
  })
}
