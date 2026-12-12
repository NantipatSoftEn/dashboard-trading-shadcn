import { createFileRoute } from '@tanstack/react-router'
import { BlogPost } from '@/features/blog/post'

export const Route = createFileRoute('/_authenticated/blog/$slug')({
  component: BlogPost,
})
