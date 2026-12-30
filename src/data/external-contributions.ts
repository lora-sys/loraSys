import overrides from '../../scripts/contribution-overrides.json'
import snapshot from './external-contributions.json'

export interface ContributionPullRequest {
  title: string
  url: string
  state: string
  mergedAt: string | null
  updatedAt: string
}

export interface ExternalContribution {
  repository: string
  repositoryUrl: string
  description: string
  label: string
  note: string
  priority: number
  prUrl: string | null
  projectUrl: string | null
  pullRequests: ContributionPullRequest[]
}

// A local build can use a snapshot from before a repository was removed.
const allowed = new Set(Object.keys(overrides).map((key) => key.toLowerCase()))
const contributions: ExternalContribution[] = snapshot.contributions
export const externalContributions = contributions.filter((item) =>
  allowed.has(item.repository.toLowerCase())
)
