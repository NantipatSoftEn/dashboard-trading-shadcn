import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { Blog } from '@/features/blog'

const blogSearchSchema = z.object({
  /** Show only posts with this tag */
  tag: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/_authenticated/blog/')({
  validateSearch: blogSearchSchema,
  component: Blog,
})
