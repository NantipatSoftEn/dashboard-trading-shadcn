import { getRouteApi, Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Main } from '@/components/layout/main'
import { BlogHeader } from './components/blog-header'
import { Markdown } from './components/markdown'
import { findPost, formatThaiDate } from './lib/posts'

const route = getRouteApi('/_authenticated/blog/$slug')

export function BlogPost() {
  const { slug } = route.useParams()
  const post = findPost(slug)

  return (
    <>
      <BlogHeader />
      <Main className='flex flex-1 flex-col gap-4'>
        <div>
          <Button variant='ghost' size='sm' asChild className='-ms-2'>
            <Link to='/blog'>
              <ArrowLeft /> บันทึกทั้งหมด
            </Link>
          </Button>
        </div>
        {!post ? (
          <p className='py-16 text-center text-muted-foreground'>
            ไม่พบโพสต์นี้
          </p>
        ) : (
          <article className='mx-auto w-full max-w-3xl pb-12'>
            <p className='text-sm text-muted-foreground'>
              {formatThaiDate(post.date)}
            </p>
            <h1 className='mt-1 text-3xl font-bold tracking-tight'>
              {post.title}
            </h1>
            {post.tags.length > 0 && (
              <div className='mt-3 flex flex-wrap gap-1'>
                {post.tags.map((t) => (
                  <Link key={t} to='/blog' search={{ tag: t }}>
                    <Badge variant='secondary'>{t}</Badge>
                  </Link>
                ))}
              </div>
            )}
            <div className='mt-6'>
              <Markdown>{post.body}</Markdown>
            </div>
          </article>
        )}
      </Main>
    </>
  )
}
