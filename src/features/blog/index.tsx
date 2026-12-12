import { getRouteApi, Link } from '@tanstack/react-router'
import { NotebookPen } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Main } from '@/components/layout/main'
import { BlogHeader } from './components/blog-header'
import { allTags, formatThaiDate, POSTS } from './lib/posts'

const route = getRouteApi('/_authenticated/blog/')

export function Blog() {
  const { tag } = route.useSearch()
  const tags = allTags(POSTS)
  const posts = tag ? POSTS.filter((p) => p.tags.includes(tag)) : POSTS

  return (
    <>
      <BlogHeader />
      <Main className='flex flex-1 flex-col gap-4 sm:gap-6'>
        <div>
          <h2 className='text-2xl font-bold tracking-tight'>บันทึก</h2>
          <p className='text-sm text-muted-foreground'>
            จดสิ่งที่วิเคราะห์และเรียนรู้ไว้อ่านทีหลัง {POSTS.length} โพสต์
          </p>
        </div>

        {tags.length > 0 && (
          <div className='flex flex-wrap gap-2'>
            <Link to='/blog' search={{}}>
              <Badge variant={tag ? 'outline' : 'default'}>ทั้งหมด</Badge>
            </Link>
            {tags.map((t) => (
              <Link key={t} to='/blog' search={{ tag: t }}>
                <Badge variant={tag === t ? 'default' : 'outline'}>{t}</Badge>
              </Link>
            ))}
          </div>
        )}

        {posts.length === 0 ? (
          <div className='flex flex-col items-center gap-2 py-16 text-muted-foreground'>
            <NotebookPen className='size-8' />
            <p>ยังไม่มีโพสต์{tag ? `ในแท็ก ${tag}` : ''}</p>
          </div>
        ) : (
          <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
            {posts.map((p) => (
              <Link
                key={p.slug}
                to='/blog/$slug'
                params={{ slug: p.slug }}
                className='group'
              >
                <Card className='h-full transition-colors group-hover:border-primary'>
                  <CardHeader>
                    <p className='text-xs text-muted-foreground'>
                      {formatThaiDate(p.date)}
                    </p>
                    <CardTitle className='leading-snug group-hover:underline'>
                      {p.title}
                    </CardTitle>
                    {p.summary && (
                      <CardDescription>{p.summary}</CardDescription>
                    )}
                    {p.tags.length > 0 && (
                      <div className='flex flex-wrap gap-1 pt-1'>
                        {p.tags.map((t) => (
                          <Badge key={t} variant='secondary'>
                            {t}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </Main>
    </>
  )
}
