/**
 * Blog posts are Markdown files in ../posts, one file per post.
 * The file name (without .md) is the post's URL slug.
 * Each file starts with a front matter block:
 *
 * ---
 * title: หัวข้อ
 * date: 2026-12-13
 * tags: ทองคำ, สถิติ
 * summary: สรุปหนึ่งบรรทัด
 * ---
 */
export type Post = {
  slug: string
  title: string
  /** YYYY-MM-DD */
  date: string
  tags: string[]
  summary: string
  /** Markdown after the front matter */
  body: string
}

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/

/** Splits a post file into its front matter fields and Markdown body. */
export function parsePost(slug: string, raw: string): Post {
  const match = raw.match(FRONT_MATTER)
  const fields: Record<string, string> = {}
  if (match) {
    for (const line of match[1].split(/\r?\n/)) {
      const i = line.indexOf(':')
      if (i <= 0) continue
      fields[line.slice(0, i).trim()] = line.slice(i + 1).trim()
    }
  }
  return {
    slug,
    title: fields.title || slug,
    date: fields.date ?? '',
    tags: (fields.tags ?? '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean),
    summary: fields.summary ?? '',
    body: match ? raw.slice(match[0].length) : raw,
  }
}

/** Newest first; same date falls back to title order. */
export function sortPosts(posts: Post[]): Post[] {
  return [...posts].sort(
    (a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title)
  )
}

const files = import.meta.glob<string>('../posts/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})

export const POSTS: Post[] = sortPosts(
  Object.entries(files).map(([path, raw]) =>
    parsePost(path.replace(/^.*\/|\.md$/g, ''), raw)
  )
)

export function findPost(slug: string): Post | undefined {
  return POSTS.find((p) => p.slug === slug)
}

export function allTags(posts: Post[]): string[] {
  return [...new Set(posts.flatMap((p) => p.tags))].sort()
}

/** 2026-12-13 -> 13 ธ.ค. 2569 */
export function formatThaiDate(date: string): string {
  const d = new Date(`${date}T00:00:00`)
  if (Number.isNaN(d.getTime())) return date
  return d.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
