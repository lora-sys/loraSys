export interface PagefindSubResult {
  url: string
  excerpt?: string
  locations?: number[]
  [key: string]: unknown
}

export interface PagefindResultData {
  url: string
  excerpt?: string
  content?: string
  raw_content?: string
  locations?: number[]
  sub_results?: PagefindSubResult[]
  meta?: { title?: string; description?: string; [key: string]: unknown }
  [key: string]: unknown
}

const SENTENCE_TERMINATORS = new Set(['。', '！', '？', '!', '?', '…'])
const SENTENCE_CLOSERS = new Set(['”', '’', '」', '』', '）', ')', '】', ']', '"', "'"])
const MAX_EXCERPT_LENGTH = 320

function decodeEntities(value: string): string {
  return value.replace(
    /&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,
    (match, entity: string) => {
      const key = entity.toLowerCase()
      if (key === 'amp') return '&'
      if (key === 'lt') return '<'
      if (key === 'gt') return '>'
      if (key === 'quot') return '"'
      if (key === 'apos') return "'"
      if (key === 'nbsp') return ' '
      const code = key.startsWith('#x')
        ? Number.parseInt(key.slice(2), 16)
        : Number.parseInt(key.slice(1), 10)
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match
    }
  )
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

interface ParsedExcerpt {
  text: string
  marks: Array<{ start: number; end: number }>
}

function parseExcerpt(html: string): ParsedExcerpt {
  let text = ''
  const marks: Array<{ start: number; end: number }> = []
  let open: number | null = null
  let last = 0
  for (const match of html.matchAll(/<[^>]+>/g)) {
    const index = match.index ?? 0
    if (index > last) text += decodeEntities(html.slice(last, index))
    const tag = match[0]
    if (/^<mark\b/i.test(tag)) open = text.length
    else if (/^<\/mark\s*>$/i.test(tag) && open !== null) {
      marks.push({ start: open, end: text.length })
      open = null
    }
    last = index + tag.length
  }
  if (last < html.length) text += decodeEntities(html.slice(last))
  if (open !== null) marks.push({ start: open, end: text.length })
  return { text, marks }
}

function isTerminator(content: string, index: number): boolean {
  const char = content[index]
  if (!char) return false
  if (SENTENCE_TERMINATORS.has(char)) return true
  if (char !== '.') return false
  let next = index + 1
  while (next < content.length && SENTENCE_CLOSERS.has(content[next])) next += 1
  const after = content[next]
  return after === undefined || /\s/.test(after)
}

function sentenceStart(content: string, from: number): number {
  for (let index = from - 1; index >= 0; index -= 1) {
    if (!isTerminator(content, index)) continue
    let start = index + 1
    while (start < from && SENTENCE_CLOSERS.has(content[start])) start += 1
    while (start < from && /\s/.test(content[start])) start += 1
    return start
  }
  return 0
}

function sentenceEnd(content: string, from: number): number {
  for (let index = from; index < content.length; index += 1) {
    if (!isTerminator(content, index)) continue
    let end = index + 1
    while (end < content.length && SENTENCE_CLOSERS.has(content[end])) end += 1
    return end
  }
  return content.length
}

export function plainExcerptText(html: string): string {
  return parseExcerpt(html).text.replace(/\s+/g, ' ').trim()
}

const TOKEN_SEPARATOR = '\u200b'

/**
 * Pagefind reports result `locations` as token indices into `raw_content`, where HTML
 * entities are escaped. Languages without spaces (such as zh-cn) separate tokens with
 * zero-width spaces; other languages separate tokens with whitespace. Map the locations
 * to offsets in decoded `content`, or return undefined when the shapes do not match.
 */
function locationOffsets(
  rawContent: string | undefined,
  content: string,
  locations: number[] | undefined
): number[] | undefined {
  if (!rawContent || !Array.isArray(locations) || locations.length === 0) return undefined
  const offsets: number[] = []
  let rebuilt = ''
  if (rawContent.includes(TOKEN_SEPARATOR)) {
    for (const rawToken of rawContent.split(TOKEN_SEPARATOR)) {
      offsets.push(rebuilt.length)
      rebuilt += decodeEntities(rawToken)
    }
  } else {
    let last = 0
    for (const match of rawContent.matchAll(/\S+/g)) {
      const index = match.index ?? 0
      if (index > last) rebuilt += decodeEntities(rawContent.slice(last, index))
      offsets.push(rebuilt.length)
      rebuilt += decodeEntities(match[0])
      last = index + match[0].length
    }
    if (last < rawContent.length) rebuilt += decodeEntities(rawContent.slice(last))
  }
  if (rebuilt !== content) return undefined
  const mapped: number[] = []
  for (const location of locations) {
    if (!Number.isInteger(location)) return undefined
    const offset = offsets[location]
    if (offset === undefined) return undefined
    mapped.push(offset)
  }
  return mapped
}

function findAnchorStart(
  content: string,
  anchor: string,
  parsed: ParsedExcerpt,
  leading: number,
  offsets: number[] | undefined
): number {
  const first = content.indexOf(anchor)
  if (first === -1 || !offsets || parsed.marks.length === 0) return first
  let match: number | undefined
  let matches = 0
  let found = first
  while (found !== -1) {
    const aligned = parsed.marks.every((mark) =>
      offsets.some(
        (offset) => offset >= found + mark.start - leading && offset < found + mark.end - leading
      )
    )
    if (aligned) {
      matches += 1
      match = found
    }
    found = content.indexOf(anchor, found + 1)
  }
  return matches === 1 && match !== undefined ? match : first
}

/**
 * Expand a Pagefind word-window excerpt to complete sentences and keep its <mark> ranges.
 * Falls back to the original HTML when the excerpt cannot be located in the page content.
 */
export function completePagefindExcerpt(
  excerptHtml: string,
  content: string,
  locations?: number[],
  rawContent?: string
): string {
  if (!excerptHtml || !content) return excerptHtml
  const parsed = parseExcerpt(excerptHtml)
  const anchor = parsed.text.trim()
  if (!anchor) return excerptHtml
  const leading = parsed.text.length - parsed.text.trimStart().length
  const found = findAnchorStart(
    content,
    anchor,
    parsed,
    leading,
    locationOffsets(rawContent, content, locations)
  )
  if (found === -1) return excerptHtml

  const anchorStart = found
  const anchorEnd = found + anchor.length
  let start = sentenceStart(content, anchorStart)
  let end = sentenceEnd(content, anchorEnd - 1)

  if (end - start > MAX_EXCERPT_LENGTH) {
    const padding = Math.max(0, Math.floor((MAX_EXCERPT_LENGTH - anchor.length) / 2))
    let cappedStart = Math.max(start, anchorStart - padding)
    let cappedEnd = Math.min(end, anchorEnd + padding)
    if (cappedStart > start) {
      const nextSpace = content.indexOf(' ', cappedStart)
      if (nextSpace !== -1 && nextSpace < anchorStart) cappedStart = nextSpace + 1
    }
    if (cappedEnd < end) {
      const previousSpace = content.lastIndexOf(' ', cappedEnd)
      if (previousSpace > anchorEnd) cappedEnd = previousSpace
    }
    start = cappedStart
    end = cappedEnd
  }

  while (start < end && /\s/.test(content[start])) start += 1
  while (end > start && /\s/.test(content[end - 1])) end -= 1
  if (start >= end) return excerptHtml

  const slice = content.slice(start, end)
  const markBase = found - leading - start
  const marks = parsed.marks
    .map((mark) => ({
      start: Math.max(0, markBase + mark.start),
      end: Math.min(slice.length, markBase + mark.end)
    }))
    .filter((mark) => mark.end > mark.start && mark.start < slice.length)

  let html = ''
  let cursor = 0
  for (const mark of marks) {
    if (mark.start > cursor) html += escapeHtml(slice.slice(cursor, mark.start))
    html += `<mark>${escapeHtml(slice.slice(mark.start, mark.end))}</mark>`
    cursor = mark.end
  }
  if (cursor < slice.length) html += escapeHtml(slice.slice(cursor))

  const prefix = start > 0 ? '… ' : ''
  const suffix = end < content.length ? ' …' : ''
  return `${prefix}${html}${suffix}`
}

/** Complete the main excerpt and nested excerpts, and drop nested duplicates of the main text. */
export function completePagefindResult(result: PagefindResultData): PagefindResultData {
  const content = typeof result.content === 'string' ? result.content : ''
  if (!content) return result
  const rawContent = typeof result.raw_content === 'string' ? result.raw_content : undefined
  const { description, ...meta } = result.meta ?? {}
  const { title } = meta
  const complete = (excerpt: string, locations?: number[]) => {
    const html = completePagefindExcerpt(excerpt, content, locations, rawContent)
    if (title && description) {
      const { text, marks } = parseExcerpt(html)
      if (text.startsWith(title) && marks.every((mark) => mark.end <= title.length))
        return escapeHtml(description)
    }
    return html
  }
  const next: PagefindResultData = { ...result, meta }
  if (typeof result.excerpt === 'string') next.excerpt = complete(result.excerpt, result.locations)
  if (Array.isArray(result.sub_results)) {
    const rootUrl = result.meta?.url || result.url
    const hasRoot = result.sub_results[0]?.url === rootUrl
    const seen = new Set<string>()
    if (hasRoot && typeof next.excerpt === 'string') seen.add(plainExcerptText(next.excerpt))
    next.sub_results = result.sub_results
      .map((sub) =>
        typeof sub.excerpt === 'string'
          ? {
              ...sub,
              excerpt: complete(sub.excerpt, sub.locations)
            }
          : sub
      )
      .filter((sub, index) => {
        if (hasRoot && index === 0) return true
        if (typeof sub.excerpt !== 'string') return true
        const key = plainExcerptText(sub.excerpt)
        if (!key || seen.has(key)) return false
        seen.add(key)
        return true
      })
  }
  return next
}
