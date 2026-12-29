import { getCollection } from 'astro:content'
import { compareArticlesByPublication } from './article-translations'

export function getBlogCollection() {
  return getCollection('blog', ({ data }) => !import.meta.env.PROD || !data.draft)
}

export async function getRecentPosts() {
  const posts = await getBlogCollection()
  return posts.sort((a, b) => {
    const left = a.data.updatedDate ?? a.data.publishDate
    const right = b.data.updatedDate ?? b.data.publishDate
    return right.getTime() - left.getTime() || compareArticlesByPublication(a, b)
  })
}
