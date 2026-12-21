import githubSnapshot from './github-projects.json'
import { featuredRankFor, isOfflineHomepage } from './project-curation'

export interface Link {
  type: 'source' | 'website' | 'contribution'
  href: string
}

export type ProjectStatus = 'building' | 'active' | 'archived'

export interface Project {
  title: string
  dates: string
  active: boolean
  description: string
  technologies: string[]
  image: string
  links: Link[]
  featured?: boolean
  featuredRank?: number
  kind: 'owned'
  status: ProjectStatus
  categories: string[]
  posterFit: 'cover' | 'contain'
  objectPosition: string
  repository: string
  source: string
  homepage?: string
  pushedAt: string
  language?: string
  stars: number
}

interface GitHubProjectRecord {
  name: string
  title: string
  summary: string
  homepage: string | null
  contributionUrl?: string
  url: string
  stars: number
  archived: boolean
  languages: Record<string, number>
  topics: string[]
  createdAt: string
  pushedAt: string
  kind: 'owned'
  status: ProjectStatus
  categories: string[]
  featuredRank: number | null
  poster: {
    localFile: string
    fit: 'cover' | 'contain'
    objectPosition: string
  }
  owner?: string
  source?: string
}

const topicLabels: Record<string, string> = {
  'agent-skill': 'Agent Skill',
  'ai-agent': 'AI Agent',
  'ai-agents': 'AI Agents',
  'claude-skill': 'Claude Skill',
  'github-pages': 'GitHub Pages',
  'image-generation': 'Image Generation',
  'multi-agent': 'Multi-Agent',
  'video-generation': 'Video Generation',
  nextjs: 'Next.js',
  nodejs: 'Node.js',
  threejs: 'Three.js',
  webgl: 'WebGL',
  web3: 'Web3',
  grpc: 'gRPC',
  llm: 'LLM'
}

const ignoredTopics = new Set([
  'open-source',
  'portfolio',
  'learning',
  'practice',
  'demo',
  'example',
  'examples',
  'project',
  'projects'
])

const formatDates = (createdAt: string, status: ProjectStatus) => {
  const created = new Date(createdAt)
  const start = new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(created)
  return status === 'building' ? `${start} — Present` : start
}

const technologiesFor = (project: GitHubProjectRecord) => {
  const languages = Object.entries(project.languages)
    .sort(([, left], [, right]) => right - left)
    .map(([language]) => language)
  const topics = project.topics
    .filter((topic) => !ignoredTopics.has(topic))
    .map(
      (topic) =>
        topicLabels[topic] ??
        topic.replace(
          /(^|-)([a-z])/g,
          (_, prefix, letter) => `${prefix ? ' ' : ''}${letter.toUpperCase()}`
        )
    )
  return [...new Set([...languages, ...topics])].slice(0, 6)
}

const records = Object.values(githubSnapshot.projects) as GitHubProjectRecord[]

const toProject = (project: GitHubProjectRecord): Project => {
  const featuredRank = featuredRankFor(project.name, project.featuredRank)
  const homepage =
    project.homepage && !isOfflineHomepage(project.homepage) ? project.homepage : undefined
  return {
    title: project.title,
    dates: formatDates(project.createdAt, project.status),
    active: project.status !== 'archived',
    description: project.summary,
    technologies: technologiesFor(project),
    image: project.poster.localFile,
    featured: featuredRank !== null,
    featuredRank: featuredRank ?? undefined,
    kind: project.kind,
    status: project.status,
    categories: project.categories,
    posterFit: project.poster.fit,
    objectPosition: project.poster.objectPosition,
    repository: project.name,
    source: project.source ?? project.owner ?? 'lora-sys',
    homepage,
    pushedAt: project.pushedAt,
    language: Object.keys(project.languages)[0],
    stars: project.stars,
    links: [
      { type: 'source', href: project.url },
      ...(project.contributionUrl
        ? [{ type: 'contribution' as const, href: project.contributionUrl }]
        : []),
      ...(homepage && homepage !== project.url
        ? [{ type: 'website' as const, href: homepage }]
        : [])
    ]
  }
}

export const projects: Project[] = records
  .map(toProject)
  .sort((left, right) => {
    if (left.featuredRank !== undefined && right.featuredRank !== undefined)
      return left.featuredRank - right.featuredRank
    if (left.featuredRank !== undefined) return -1
    if (right.featuredRank !== undefined) return 1
    return new Date(right.pushedAt).getTime() - new Date(left.pushedAt).getTime()
  })
