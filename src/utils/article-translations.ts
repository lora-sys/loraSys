import type { CollectionEntry } from 'astro:content'

type Article = CollectionEntry<'blog'>

export const articleLanguage = (post: Article) => post.data.language ?? 'zh-CN'

export const originalArticleId = (post: Article) => post.data.translationOf ?? post.id

export function alternateArticle(post: Article, posts: Article[]): Article | undefined {
  const originalId = originalArticleId(post)
  return posts.find(
    (candidate) =>
      candidate.id !== post.id &&
      !candidate.data.draft &&
      originalArticleId(candidate) === originalId &&
      articleLanguage(candidate) !== articleLanguage(post)
  )
}

export function recentEnglishArticles<T extends { data: { language?: string } }>(posts: T[], limit = 3): T[] {
  return posts.filter((post) => post.data.language === 'en-US').slice(0, limit)
}

/** Newest published first; same-day bilingual pairs stay together with the Chinese original first. */
export const compareArticlesByPublication = (left: Article, right: Article) => {
  const byDate = right.data.publishDate.valueOf() - left.data.publishDate.valueOf()
  if (byDate !== 0) return byDate
  const leftOriginal = originalArticleId(left)
  const rightOriginal = originalArticleId(right)
  if (leftOriginal !== rightOriginal) return leftOriginal.localeCompare(rightOriginal)
  const leftEnglish = articleLanguage(left) === 'en-US' ? 1 : 0
  const rightEnglish = articleLanguage(right) === 'en-US' ? 1 : 0
  if (leftEnglish !== rightEnglish) return leftEnglish - rightEnglish
  return left.id.localeCompare(right.id)
}

/**
 * Neighbours are chosen from publication dates in the same language, not from
 * positions in the input array. Same-day articles are never newer or older.
 */
export function adjacentPublishedArticles(post: Article, posts: Article[]) {
  const language = articleLanguage(post)
  const current = post.data.publishDate.valueOf()
  const candidates = posts.filter(
    (entry) =>
      entry.id !== post.id && !entry.data.draft && articleLanguage(entry) === language
  )
  const newer = candidates
    .filter((entry) => entry.data.publishDate.valueOf() > current)
    .sort(compareArticlesByPublication)
    .at(-1)
  const older = candidates
    .filter((entry) => entry.data.publishDate.valueOf() < current)
    .sort(compareArticlesByPublication)[0]
  return { newer, older }
}
