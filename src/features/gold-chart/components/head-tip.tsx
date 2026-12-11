import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'

/** Table header text with an explanation on hover. */
export function HeadTip({
  label,
  tip,
}: {
  label: React.ReactNode
  tip: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger className='cursor-help underline decoration-dotted underline-offset-4'>
        {label}
      </TooltipTrigger>
      <TooltipContent className='max-w-72'>{tip}</TooltipContent>
    </Tooltip>
  )
}
