import { describe, expect, it } from 'vitest'
import { allTags, parsePost, POSTS, sortPosts } from './posts'

describe('parsePost', () => {
  it('reads front matter and body', () => {
    const p = parsePost(
      'a',
      '---\ntitle: หัวข้อ: ทอง\ndate: 2026-12-13\ntags: ทองคำ, สถิติ ,\nsummary: สั้น ๆ\n---\n# Hello\n'
    )
    expect(p).toEqual({
      slug: 'a',
      title: 'หัวข้อ: ทอง',
      date: '2026-12-13',
      tags: ['ทองคำ', 'สถิติ'],
      summary: 'สั้น ๆ',
      body: '# Hello\n',
    })
  })

  it('falls back to slug and whole text without front matter', () => {
    const p = parsePost('note', 'just text')
    expect(p.title).toBe('note')
    expect(p.body).toBe('just text')
    expect(p.tags).toEqual([])
  })
})

describe('posts list', () => {
  it('sorts newest first', () => {
    const a = parsePost('a', '---\ndate: 2026-01-01\n---\n')
    const b = parsePost('b', '---\ndate: 2026-12-01\n---\n')
    expect(sortPosts([a, b]).map((p) => p.slug)).toEqual(['b', 'a'])
  })

  it('loads the post files with a title and date', () => {
    expect(POSTS.length).toBeGreaterThan(0)
    for (const p of POSTS) {
      expect(p.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(p.title).not.toBe(p.slug)
    }
    expect(allTags(POSTS).length).toBeGreaterThan(0)
  })
})
