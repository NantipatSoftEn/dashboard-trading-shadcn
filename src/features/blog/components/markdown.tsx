import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'

const components: Components = {
  h1: ({ className, ...p }) => (
    <h1 className={cn('mt-8 text-2xl font-bold', className)} {...p} />
  ),
  h2: ({ className, ...p }) => (
    <h2
      className={cn('mt-8 border-b pb-2 text-xl font-semibold', className)}
      {...p}
    />
  ),
  h3: ({ className, ...p }) => (
    <h3 className={cn('mt-6 text-lg font-semibold', className)} {...p} />
  ),
  p: ({ className, ...p }) => (
    <p className={cn('mt-3 leading-7', className)} {...p} />
  ),
  ul: ({ className, ...p }) => (
    <ul className={cn('ms-6 mt-3 list-disc space-y-1', className)} {...p} />
  ),
  ol: ({ className, ...p }) => (
    <ol className={cn('ms-6 mt-3 list-decimal space-y-1', className)} {...p} />
  ),
  li: ({ className, ...p }) => (
    <li className={cn('leading-7', className)} {...p} />
  ),
  a: ({ className, ...p }) => (
    <a
      className={cn('font-medium underline underline-offset-4', className)}
      target={p.href?.startsWith('http') ? '_blank' : undefined}
      rel='noreferrer'
      {...p}
    />
  ),
  blockquote: ({ className, ...p }) => (
    <blockquote
      className={cn(
        'mt-4 rounded-md border-s-4 border-primary bg-muted/50 px-4 py-1',
        className
      )}
      {...p}
    />
  ),
  code: ({ className, ...p }) => (
    <code
      className={cn(
        'rounded bg-muted px-1.5 py-0.5 font-mono text-sm',
        className
      )}
      {...p}
    />
  ),
  pre: ({ className, ...p }) => (
    <pre
      className={cn(
        'mt-4 overflow-x-auto rounded-md bg-muted p-4 [&_code]:bg-transparent [&_code]:p-0',
        className
      )}
      {...p}
    />
  ),
  hr: () => <hr className='my-6' />,
  table: ({ className, ...p }) => (
    <div className='mt-4 w-full overflow-x-auto rounded-md border'>
      <table className={cn('w-full text-sm', className)} {...p} />
    </div>
  ),
  thead: ({ className, ...p }) => (
    <thead className={cn('bg-muted/50', className)} {...p} />
  ),
  tr: ({ className, ...p }) => (
    <tr className={cn('border-b last:border-0', className)} {...p} />
  ),
  th: ({ className, ...p }) => (
    <th className={cn('px-3 py-2 text-start font-medium', className)} {...p} />
  ),
  td: ({ className, ...p }) => (
    <td className={cn('px-3 py-2 tabular-nums', className)} {...p} />
  ),
  img: ({ className, alt, ...p }) => (
    <img
      className={cn('mt-4 w-full rounded-md border', className)}
      alt={alt ?? ''}
      loading='lazy'
      {...p}
    />
  ),
}

export function Markdown({ children }: { children: string }) {
  return (
    <div className='text-[15px] [&>*:first-child]:mt-0'>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  )
}
