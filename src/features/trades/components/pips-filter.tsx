import { useState } from 'react'
import { PlusCircledIcon } from '@radix-ui/react-icons'
import { type Column } from '@tanstack/react-table'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { type Position } from '../data/types'
import {
  PIP_PRESETS,
  type PipSide,
  formatPipFilter,
  parsePipFilter,
} from '../lib/pips'

const sides: { value: PipSide; label: string }[] = [
  { value: 'win', label: 'ชนะ' },
  { value: 'loss', label: 'แพ้' },
  { value: 'any', label: 'ทั้งสอง' },
]

const sideLabel = (side: PipSide) => sides.find((s) => s.value === side)!.label

/** Toolbar filter: trades that won and/or lost at least N pips (MT5 points). */
export function PipsFilter({ column }: { column: Column<Position, unknown> }) {
  const current = parsePipFilter(column.getFilterValue())
  const [side, setSide] = useState<PipSide>(current?.side ?? 'any')
  const [text, setText] = useState(current ? String(current.min) : '')

  const apply = (nextSide: PipSide, nextText: string) => {
    setSide(nextSide)
    setText(nextText)
    const min = Number(nextText)
    column.setFilterValue(
      nextText.trim() !== '' && Number.isFinite(min) && min >= 0
        ? formatPipFilter({ side: nextSide, min })
        : undefined
    )
  }

  return (
    <Popover
      onOpenChange={(open) => {
        // Follow the URL / Reset button when reopening
        if (open) {
          setSide(current?.side ?? 'any')
          setText(current ? String(current.min) : '')
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button variant='outline' size='sm' className='h-8 border-dashed'>
          <PlusCircledIcon className='size-4' />
          Pips
          {current && (
            <>
              <Separator orientation='vertical' className='mx-2 h-4' />
              <Badge
                variant='secondary'
                className='rounded-sm px-1 font-normal'
              >
                {sideLabel(current.side)} ≥ {current.min.toLocaleString()}
              </Badge>
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className='w-72 space-y-3' align='start'>
        <div className='grid grid-cols-3 gap-1 rounded-md bg-muted p-1'>
          {sides.map((s) => (
            <button
              key={s.value}
              type='button'
              onClick={() => apply(s.value, text)}
              className={cn(
                'rounded-sm px-2 py-1 text-sm',
                side === s.value
                  ? 'bg-background font-medium shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
              aria-pressed={side === s.value}
            >
              {s.label}
            </button>
          ))}
        </div>
        <label className='flex items-center gap-2 text-sm'>
          อย่างน้อย
          <Input
            type='number'
            inputMode='numeric'
            min={0}
            step={100}
            value={text}
            onChange={(e) => apply(side, e.target.value)}
            placeholder='เช่น 1500'
            className='h-8 flex-1'
          />
          pip
        </label>
        <div className='flex flex-wrap gap-1'>
          {PIP_PRESETS.map((v) => (
            <Button
              key={v}
              variant={current?.min === v ? 'default' : 'outline'}
              size='sm'
              className='h-7 px-2 tabular-nums'
              onClick={() => apply(side, String(v))}
            >
              {v.toLocaleString()}
            </Button>
          ))}
        </div>
        <p className='text-xs text-muted-foreground'>
          นับจากระยะราคาเปิดถึงปิดเป็นจุดของ MT5 (ทอง $1 = 100 pip)
          ชนะ/แพ้ตามทิศราคา ไม่ใช่กำไรเป็นเงิน ไม้ที่ยังเปิดอยู่จะไม่แสดง
        </p>
        {current && (
          <Button
            variant='ghost'
            size='sm'
            className='h-8 w-full'
            onClick={() => apply(side, '')}
          >
            ล้างตัวกรอง Pips
          </Button>
        )}
      </PopoverContent>
    </Popover>
  )
}
