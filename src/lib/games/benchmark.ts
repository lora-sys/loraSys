import type { LocalizedText } from '../../data/games'
import type { EvalCaseView } from './catalog'

export const weights = [30, 25, 20, 15, 10] as const
type Grade = 0 | 1 | 2 | 3 | 4
export type Grades = [Grade, Grade, Grade, Grade, Grade]

export type Assessment =
  | {
      version: string
      grades: Grades
      observation: LocalizedText
      loadMs: number
      minTarget: number
      maxTarget: number
    }
  | { excluded: LocalizedText }

export interface Review {
  task: LocalizedText
  results: Record<string, Assessment>
}

export function score(grades: Grades): number {
  return weights.reduce((sum, weight, index) => sum + weight * grades[index], 0) / 4
}

export function standings(cases: EvalCaseView[], reviews: Record<string, Review>) {
  const models = new Map(
    cases.flatMap((item) => item.models.map((model) => [model.id, model.name] as const))
  )
  const rows = Array.from(models, ([id, name]) => {
    const results = cases.map((item) => {
      if (!item.models.some((model) => model.id === id)) return null
      const result = reviews[item.id]?.results[id]
      return result && 'grades' in result ? result.grades : null
    })
    const complete = results.filter((grades) => grades !== null)
    const points = results.map((grades) => grades && score(grades))
    const total =
      complete.length === cases.length
        ? Math.round(
            (10 * complete.reduce((sum, grades) => sum + score(grades), 0)) / cases.length
          ) / 10
        : null
    const means = weights.map((_, i) =>
      total === null ? null : complete.reduce((sum, grades) => sum + grades[i], 0) / cases.length
    )
    return { id, name, points, means, total, count: complete.length, rank: null as number | null }
  })
  rows.sort((a, b) => (b.total ?? -1) - (a.total ?? -1))
  for (const [i, row] of rows.entries()) {
    if (row.total !== null) row.rank = rows[i - 1]?.total === row.total ? rows[i - 1].rank : i + 1
  }
  return rows
}
