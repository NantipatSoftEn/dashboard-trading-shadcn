import { format } from 'date-fns'
import { CalendarRange, X } from 'lucide-react'
import { type DateRange } from 'react-day-picker'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { type DayRange, rangeLabel } from '../lib/range'

const toDate = (key?: string) => {
  if (!key) return undefined
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const toKey = (date?: Date) => (date ? format(date, 'yyyy-MM-dd') : undefined)

type RangePickerProps = {
  value: DayRange
  /** The custom range is the one in use */
  active: boolean
  onChange: (next: DayRange) => void
  /** Hint under the calendar */
  note?: string
}

/** Button that opens a two-month calendar to pick a from–to range of Thai days. */
export function RangePicker({
  value,
  active,
  onChange,
  note = 'คลิกวันเริ่ม แล้วคลิกวันสุดท้าย (รวมทั้งสองวัน ตามเวลาไทย)',
}: RangePickerProps) {
  const selected: DateRange | undefined = value.from
    ? { from: toDate(value.from), to: toDate(value.to) }
    : undefined

  return (
    <div className='flex items-center'>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            size='sm'
            variant={active ? 'default' : 'outline'}
            className={active ? 'rounded-e-none' : undefined}
          >
            <CalendarRange />
            {active ? rangeLabel('custom', value) : 'เลือกช่วงวัน'}
          </Button>
        </PopoverTrigger>
        <PopoverContent className='w-auto p-0' align='start'>
          <Calendar
            mode='range'
            numberOfMonths={2}
            weekStartsOn={1}
            captionLayout='dropdown'
            defaultMonth={toDate(value.from) ?? addMonths(new Date(), -1)}
            selected={selected}
            onSelect={(r) =>
              r?.from &&
              onChange({ from: toKey(r.from), to: toKey(r.to ?? r.from) })
            }
            disabled={(date: Date) => date > new Date()}
          />
          <p className='border-t px-3 py-2 text-xs text-muted-foreground'>
            {note}
          </p>
        </PopoverContent>
      </Popover>
      {active && (
        <Button
          size='sm'
          variant='default'
          className='rounded-s-none border-s border-s-primary-foreground/20 px-2'
          aria-label='ล้างช่วงวัน'
          onClick={() => onChange({})}
        >
          <X />
        </Button>
      )}
    </div>
  )
}

function addMonths(date: Date, by: number) {
  return new Date(date.getFullYear(), date.getMonth() + by, 1)
}
