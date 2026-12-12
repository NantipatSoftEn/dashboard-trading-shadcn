import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { RangePicker } from '@/features/analytics/components/range-picker'
import { phaseColor } from '@/features/gold-chart/lib/phases'
import {
  PHASE_FILTER_LABEL,
  PHASE_FILTERS,
  type PhaseFilter,
  type PhaseMode,
  STATS_PRESET_LABEL,
  STATS_PRESETS,
  type StatsRange,
} from '@/features/gold-chart/lib/stats-scope'

const dateFmt = new Intl.DateTimeFormat('th-TH-u-ca-gregory', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** Colour dot of a filter option */
function filterColor(f: PhaseFilter) {
  if (f === 'all') return null
  const [phase, side] = f.split('-') as [
    'consolidation' | 'expansion' | 'retracement' | 'reversal',
    string | undefined,
  ]
  return phaseColor({ phase, dir: side === 'down' ? -1 : side ? 1 : 0 })
}

/** "Last N months/years": typed number, applied as it changes. */
function LastInput({
  range,
  onRange,
}: {
  range: StatsRange
  onRange: (r: StatsRange) => void
}) {
  const active = range.kind === 'last'
  const [n, setN] = useState(active ? String(range.n) : '')
  const [unit, setUnit] = useState<'month' | 'year'>(
    active ? range.unit : 'month'
  )
  // Empty while another range is in use, unless being typed in
  const [editing, setEditing] = useState(false)

  const apply = (text: string, u: 'month' | 'year') => {
    const v = Math.round(Number(text))
    if (Number.isFinite(v) && v > 0) onRange({ kind: 'last', n: v, unit: u })
  }

  return (
    <div
      className={`flex items-center gap-1 rounded-md ${active ? 'ring-2 ring-primary' : ''}`}
    >
      <span className='ps-1 text-sm text-muted-foreground'>ย้อนหลัง</span>
      <Input
        type='number'
        min={1}
        inputMode='numeric'
        aria-label='ย้อนหลังกี่เดือนหรือปี'
        placeholder='N'
        className='h-8 w-16 tabular-nums'
        value={active || editing ? n : ''}
        onFocus={() => setEditing(true)}
        onBlur={() => setEditing(false)}
        onChange={(e) => {
          setN(e.target.value)
          apply(e.target.value, unit)
        }}
      />
      <Select
        value={unit}
        onValueChange={(v) => {
          const u = v as 'month' | 'year'
          setUnit(u)
          apply(n, u)
        }}
      >
        <SelectTrigger size='sm' className='h-8 w-20' aria-label='หน่วย'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='month'>เดือน</SelectItem>
          <SelectItem value='year'>ปี</SelectItem>
        </SelectContent>
      </Select>
    </div>
  )
}

export function StatsToolbar({
  range,
  onRange,
  span,
  phaseFilter,
  onPhaseFilter,
  phaseMode,
  onPhaseMode,
  phaseTf,
}: {
  range: StatsRange
  onRange: (r: StatsRange) => void
  /** First and last bar time (broker) inside the range */
  span: [number, number] | null
  phaseFilter: PhaseFilter
  onPhaseFilter: (f: PhaseFilter) => void
  phaseMode: PhaseMode
  onPhaseMode: (m: PhaseMode) => void
  /** Timeframe whose phases the open tab uses */
  phaseTf: string
}) {
  const dates = range.kind === 'dates' ? range : {}
  return (
    <div className='flex flex-col gap-3 rounded-lg border p-3'>
      <div className='flex flex-wrap items-center gap-2'>
        <span className='text-sm font-medium'>ช่วงเวลา</span>
        {STATS_PRESETS.map((p) => {
          const on = range.kind === 'preset' && range.preset === p
          return (
            <Button
              key={p}
              type='button'
              size='sm'
              variant={on ? 'default' : 'outline'}
              aria-pressed={on}
              className='h-8 px-3'
              onClick={() => onRange({ kind: 'preset', preset: p })}
            >
              {STATS_PRESET_LABEL[p]}
            </Button>
          )
        })}
        <LastInput range={range} onRange={onRange} />
        <RangePicker
          value={dates}
          active={range.kind === 'dates'}
          note='คลิกวันเริ่ม แล้วคลิกวันสุดท้าย (รวมทั้งสองวัน ตามวันที่ของโบรกเกอร์)'
          onChange={(next) =>
            onRange(
              next.from
                ? { kind: 'dates', from: next.from, to: next.to }
                : { kind: 'preset', preset: 'all' }
            )
          }
        />
        <span className='text-xs text-muted-foreground tabular-nums'>
          {span
            ? `ข้อมูล ${dateFmt.format(new Date(span[0] * 1000))} – ${dateFmt.format(new Date(span[1] * 1000))}`
            : 'ไม่มีแท่งในช่วงนี้'}
        </span>
      </div>

      <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
        <div className='flex items-center gap-2'>
          <span className='text-sm font-medium'>เฟส ({phaseTf})</span>
          <Select
            value={phaseFilter}
            onValueChange={(v) => onPhaseFilter(v as PhaseFilter)}
          >
            <SelectTrigger
              size='sm'
              className='h-8 w-48'
              aria-label='กรองตามเฟส'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PHASE_FILTERS.map((f) => {
                const color = filterColor(f)
                return (
                  <SelectItem key={f} value={f}>
                    {color && (
                      <span
                        className='size-2 rounded-full'
                        style={{ backgroundColor: color }}
                      />
                    )}
                    {PHASE_FILTER_LABEL[f]}
                  </SelectItem>
                )
              })}
            </SelectContent>
          </Select>
        </div>
        <label className='flex items-center gap-2 text-sm'>
          <Switch
            checked={phaseMode === 'hindsight'}
            onCheckedChange={(on) => onPhaseMode(on ? 'hindsight' : 'known')}
          />
          <Tooltip>
            <TooltipTrigger className='cursor-help underline decoration-dotted underline-offset-4'>
              {phaseMode === 'hindsight'
                ? 'เฟสแบบรู้ทีหลัง (ตรงกับสีบนกราฟ)'
                : 'เฟสที่รู้ ณ ตอนเปิดแท่ง'}
            </TooltipTrigger>
            <TooltipContent className='max-w-80'>
              ปิด (ค่าเริ่มต้น) = ใช้เฟสที่รู้ตอนแท่งก่อนหน้าปิด
              คือสิ่งที่เห็นตอนเริ่มเทรดแท่งนั้น ไม่ใช้แท่งในอนาคตเลย
              สถิติจึงเอาไปใช้เทรดจริงได้ · เปิด =
              ใช้เฟสของแท่งนั้นเองแบบที่ระบายสีบนกราฟ
              ซึ่งย้อนเปลี่ยนสีได้เมื่อมีแท่งใหม่ (เช่น แท่งเบรกจะเป็น Expansion
              ก็ต่อเมื่อมีแท่ง Displacement ตามมา) สถิติจะดูดีเกินจริง
            </TooltipContent>
          </Tooltip>
        </label>
        <span className='text-xs text-muted-foreground'>
          ใช้ค่าพารามิเตอร์เฟสชุดเดียวกับหน้ากราฟทองคำ
        </span>
      </div>
    </div>
  )
}
