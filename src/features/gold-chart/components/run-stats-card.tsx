import { Plus, RotateCcw, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { type RunStatsSettings } from '../data/run-settings'
import {
  DEFAULT_LOOKAHEAD,
  DEFAULT_RUN_RULES,
  MAX_LOOKAHEAD,
  type RuleResult,
  type RunRule,
  type SideStats,
} from '../lib/runs'
import { HeadTip } from './head-tip'

export const RUN_REVERSED_COLOR = '#16a34a'
export const RUN_HELD_COLOR = '#9ca3af'

const n = (v: number) => v.toLocaleString('en-US')
const pct = (v: number | null) => (v === null ? '–' : `${v.toFixed(1)}%`)

function sidePct(s: SideStats) {
  const done = s.reached - s.pending
  return done > 0 ? (s.reversed / done) * 100 : null
}

function SideCell({ s }: { s: SideStats }) {
  return (
    <span className='tabular-nums'>
      {n(s.reversed)}/{n(s.reached - s.pending)}{' '}
      <span className='text-muted-foreground'>({pct(sidePct(s))})</span>
    </span>
  )
}

function NumberInput({
  value,
  onChange,
  label,
  className,
}: {
  value: number
  onChange: (v: number) => void
  label: string
  className?: string
}) {
  return (
    <Input
      type='number'
      min={0}
      aria-label={label}
      className={cn('h-8 w-24 tabular-nums', className)}
      value={value}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        const v = Number(e.target.value)
        if (Number.isFinite(v) && v >= 0) onChange(v)
      }}
    />
  )
}

export function RunStatsCard({
  settings,
  onSettings,
  results,
  activeId,
  onSelect,
  loading,
  barCount,
  children,
}: {
  settings: RunStatsSettings
  onSettings: (next: Partial<RunStatsSettings>) => void
  /** Same order as settings.rules */
  results: RuleResult[]
  activeId: string | null
  onSelect: (id: string | null) => void
  loading: boolean
  /** D1 bars in the chosen range */
  barCount: number
  /** Shown under the rules, e.g. the clicked rule's history */
  children?: React.ReactNode
}) {
  const setRule = (id: string, next: Partial<RunRule>) =>
    onSettings({
      rules: settings.rules.map((r) => (r.id === id ? { ...r, ...next } : r)),
    })

  return (
    <Card>
      <CardContent className='flex flex-col gap-3'>
        <div className='flex items-start justify-between gap-3'>
          <div className='min-w-0 flex-1'>
            <h3 className='font-semibold'>สถิติวิ่งแล้วกลับตัว · D1</h3>
            <p className='text-sm text-muted-foreground'>
              แท่ง D1 ที่ High − Low ถึงเกณฑ์ แล้วราคากลับจากปลายแท่ง
              (แท่งเขียววัดจาก High ลง แท่งแดงวัดจาก Low ขึ้น) ได้ถึงระยะที่ตั้ง
              · % = ของระยะที่แท่งนั้นวิ่งจริง · คลิกแถวเพื่อดูประวัติ
              แล้วคลิกการ์ดเพื่อเปิดบนกราฟ D1
            </p>
          </div>
          <Button
            variant='ghost'
            size='sm'
            onClick={() =>
              onSettings({
                rules: DEFAULT_RUN_RULES,
                lookahead: DEFAULT_LOOKAHEAD,
                range: 'all',
              })
            }
          >
            <RotateCcw className='size-4' /> ค่าเริ่มต้น
          </Button>
        </div>

        <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
          <label className='flex items-center gap-2 text-sm'>
            <Tooltip>
              <TooltipTrigger className='cursor-help text-muted-foreground underline decoration-dotted underline-offset-4'>
                ดูกี่วันถัดไป
              </TooltipTrigger>
              <TooltipContent className='max-w-72'>
                0 = ดูแค่ราคาปิดของแท่งที่วิ่ง · 1 = รวมแท่งถัดไป 1 วัน ฯลฯ
                แท่งล่าสุดที่ยังไม่ครบจำนวนวันและยังไม่กลับตัว นับเป็น
                &quot;รอ&quot; ไม่คิดใน %
              </TooltipContent>
            </Tooltip>
            <Input
              type='number'
              min={0}
              max={MAX_LOOKAHEAD}
              className='h-8 w-20 tabular-nums'
              value={settings.lookahead}
              onChange={(e) => {
                const v = Math.round(Number(e.target.value))
                if (Number.isFinite(v))
                  onSettings({
                    lookahead: Math.min(MAX_LOOKAHEAD, Math.max(0, v)),
                  })
              }}
            />
          </label>
          <span className='text-xs text-muted-foreground tabular-nums'>
            {n(barCount)} แท่ง D1 ในช่วงเวลาที่เลือก
          </span>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                <HeadTip
                  label='วิ่ง ≥ (จุด)'
                  tip='เกณฑ์ของแท่งที่วิ่ง: High − Low ของแท่ง D1 ต้องถึงกี่จุด (point ของโบรกเกอร์) · แก้ตัวเลขในช่องได้'
                />
              </TableHead>
              <TableHead>
                <HeadTip
                  label='กลับตัว ≥'
                  tip='ราคาต้องกลับจากปลายแท่งอย่างน้อยเท่านี้ เป็นจุด หรือ % ของระยะที่แท่งนั้นวิ่ง (กดปุ่มเพื่อสลับหน่วย) · แท่งเขียววัดจาก High ลง แท่งแดงวัดจาก Low ขึ้น'
                />
              </TableHead>
              <TableHead className='text-right'>
                <HeadTip
                  label='วิ่งถึง'
                  tip='จำนวนแท่งที่ High − Low ถึงเกณฑ์ ในช่วงเวลาและเฟสที่เลือก · "รอ" = แท่งล่าสุดที่ยังดูวันถัดไปไม่ครบและยังไม่กลับตัว'
                />
              </TableHead>
              <TableHead className='text-right'>
                <HeadTip
                  label='กลับตัว'
                  tip='จำนวนแท่งที่ราคากลับได้ถึงระยะที่ตั้ง ภายในราคาปิดของแท่งนั้นและจำนวนวันถัดไปที่ตั้งไว้'
                />
              </TableHead>
              <TableHead className='text-right'>
                <HeadTip
                  label='%'
                  tip='กลับตัว ÷ (วิ่งถึง − รอ) × 100 · แท่งที่ยังรอไม่นับ'
                />
              </TableHead>
              <TableHead className='text-right'>
                <HeadTip
                  label='แท่งเขียว'
                  tip='เฉพาะแท่งที่วิ่งเป็นแท่งเขียว (Close ≥ Open): กลับตัว/จบแล้ว (%) วัดจาก High ลง'
                />
              </TableHead>
              <TableHead className='text-right'>
                <HeadTip
                  label='แท่งแดง'
                  tip='เฉพาะแท่งที่วิ่งเป็นแท่งแดง (Close < Open): กลับตัว/จบแล้ว (%) วัดจาก Low ขึ้น'
                />
              </TableHead>
              <TableHead className='w-10' />
            </TableRow>
          </TableHeader>
          <TableBody>
            {settings.rules.map((rule, i) => {
              const r = results[i]
              const active = rule.id === activeId
              return (
                <TableRow
                  key={rule.id}
                  data-state={active ? 'selected' : undefined}
                  className='cursor-pointer'
                  onClick={() => onSelect(active ? null : rule.id)}
                >
                  <TableCell>
                    <NumberInput
                      label='วิ่งอย่างน้อยกี่จุด'
                      value={rule.minRun}
                      onChange={(v) => setRule(rule.id, { minRun: v })}
                    />
                  </TableCell>
                  <TableCell>
                    <div className='flex items-center gap-1'>
                      <NumberInput
                        label='กลับตัวอย่างน้อย'
                        className='w-20'
                        value={rule.reversal}
                        onChange={(v) => setRule(rule.id, { reversal: v })}
                      />
                      <Button
                        type='button'
                        size='sm'
                        variant='outline'
                        className='h-8 w-12 px-0'
                        title='สลับหน่วย จุด / % ของระยะที่วิ่ง'
                        onClick={(e) => {
                          e.stopPropagation()
                          setRule(rule.id, {
                            unit: rule.unit === 'pct' ? 'points' : 'pct',
                          })
                        }}
                      >
                        {rule.unit === 'pct' ? '%' : 'จุด'}
                      </Button>
                    </div>
                  </TableCell>
                  {loading || !r ? (
                    <TableCell colSpan={5}>
                      <Skeleton className='h-5 w-full' />
                    </TableCell>
                  ) : (
                    <>
                      <TableCell className='text-right tabular-nums'>
                        {n(r.reached)}
                        {r.pending > 0 && (
                          <span className='text-xs text-muted-foreground'>
                            {' '}
                            (รอ {r.pending})
                          </span>
                        )}
                      </TableCell>
                      <TableCell className='text-right font-semibold tabular-nums'>
                        {n(r.reversed)}
                      </TableCell>
                      <TableCell className='text-right font-semibold tabular-nums'>
                        {pct(r.pct)}
                      </TableCell>
                      <TableCell className='text-right'>
                        <SideCell s={r.up} />
                      </TableCell>
                      <TableCell className='text-right'>
                        <SideCell s={r.down} />
                      </TableCell>
                    </>
                  )}
                  <TableCell>
                    <Button
                      type='button'
                      size='icon'
                      variant='ghost'
                      className='size-8'
                      aria-label='ลบกฎ'
                      onClick={(e) => {
                        e.stopPropagation()
                        if (active) onSelect(null)
                        onSettings({
                          rules: settings.rules.filter((x) => x.id !== rule.id),
                        })
                      }}
                    >
                      <Trash2 className='size-4' />
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>

        <div className='flex flex-wrap items-center justify-between gap-2'>
          <Button
            variant='outline'
            size='sm'
            onClick={() =>
              onSettings({
                rules: [
                  ...settings.rules,
                  {
                    id: `r${Date.now()}`,
                    minRun: 5000,
                    reversal: 2500,
                    unit: 'points',
                  },
                ],
              })
            }
          >
            <Plus className='size-4' /> เพิ่มกฎ
          </Button>
          <p className='flex items-center gap-3 text-xs text-muted-foreground'>
            <span className='flex items-center gap-1'>
              <span
                className='size-2 rounded-full'
                style={{ backgroundColor: RUN_REVERSED_COLOR }}
              />
              กลับตัว
            </span>
            <span className='flex items-center gap-1'>
              <span
                className='size-2 rounded-full'
                style={{ backgroundColor: RUN_HELD_COLOR }}
              />
              ไม่กลับ / รอ
            </span>
            · เขียว/แดง = กลับตัว/จบแล้ว
          </p>
        </div>
        {children}
      </CardContent>
    </Card>
  )
}
