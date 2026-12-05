import type { Project } from './projects'

export type ContentOpportunityPriority = 'High' | 'Medium'
export type ContentOpportunityFormat = 'Build note' | 'Project update' | 'Lab note'

export interface ContentOpportunity {
  repository: string
  title: string
  source: string
  status: Project['status']
  pushedAt: string
  priority: ContentOpportunityPriority
  format: ContentOpportunityFormat
  reason: string
}

export const getContentOpportunities = ({
  projects,
  linkedRepositories
}: {
  projects: Pick<Project, 'repository' | 'title' | 'pushedAt' | 'source' | 'status' | 'featuredRank'>[]
  linkedRepositories: Set<string>
}): ContentOpportunity[] =>
  projects
    .filter((project) => project.status !== 'archived' && !linkedRepositories.has(project.repository))
    .map((project) => {
      const priority: ContentOpportunityPriority = project.featuredRank !== undefined || project.status === 'building' ? 'High' : 'Medium'
      const format: ContentOpportunityFormat =
        project.source === 'ACAMLab' ? 'Lab note' : project.status === 'building' ? 'Build note' : 'Project update'
      const reason =
        project.featuredRank !== undefined
          ? 'Featured work without a Story'
          : project.status === 'building'
            ? 'Active build needs context'
            : 'Recent repository push'
      return { ...project, priority, format, reason }
    })
    .sort((left, right) => {
      const priorityDelta = left.priority === right.priority ? 0 : left.priority === 'High' ? -1 : 1
      return priorityDelta || new Date(right.pushedAt).getTime() - new Date(left.pushedAt).getTime()
    })
