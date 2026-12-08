import { Info } from 'lucide-react'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

/** A stat name with a Thai explanation behind an info button. */
export function InfoLabel({ label, info }: { label: string; info: string }) {
  return (
    <span className='inline-flex items-center gap-1'>
      {label}
      <Popover>
        <PopoverTrigger
          className='rounded-full text-muted-foreground hover:text-foreground'
          aria-label={`${label} คืออะไร`}
        >
          <Info className='size-3.5' />
        </PopoverTrigger>
        <PopoverContent className='w-64 text-sm font-normal'>
          {info}
        </PopoverContent>
      </Popover>
    </span>
  )
}
