import { cn } from '@/lib/utils'
import { type PhaseBar, phaseColor } from '../lib/phases'
import { PHASE_FILTER_LABEL, phaseKey } from '../lib/stats-scope'

/** Short coloured tag of a price delivery phase. */
export function PhaseChip({
  phase,
  prefix,
  className,
}: {
  phase: PhaseBar | null
  prefix?: string
  className?: string
}) {
  if (!phase) return null
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] whitespace-nowrap',
        className
      )}
      style={{ backgroundColor: `${phaseColor(phase)}26` }}
    >
      <span
        className='size-2 shrink-0 rounded-full'
        style={{ backgroundColor: phaseColor(phase) }}
      />
      {prefix}
      {PHASE_FILTER_LABEL[phaseKey(phase)]}
    </span>
  )
}
