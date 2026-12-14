import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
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
  DEFAULT_PA_SETTINGS,
  PA_TIMEFRAMES,
  type PaSettings,
} from '../data/pa-settings'
import { type Candle } from '../lib/candles'
import {
  MAX_PA_LOOKAHEAD,
  type PaEvent,
  type PaStats,
  type PaSummary,
  type Spread,
} from '../lib/pa-reversals'
import { type PhaseBar } from '../lib/phases'
import { HeadTip } from './head-tip'
import { PhaseChip } from './phase-chip'

const UP = '#16a34a'
const DOWN = '#dc2626'
const P_COLOR = '#f59e0b'
const PAGE = 12
/** Bars drawn before the pair's first bar */
const BEFORE = 3
/** At most this many bars drawn after the PA */
const AFTER_MAX = 40

const n = (v: number | null) =>
  v === null ? '–' : Math.round(v).toLocaleString('en-US')
const pct = (v: number | null) => (v === null ? '–' : `${v.toFixed(1)}%`)

const dateFmt = new Intl.DateTimeFormat('th-TH-u-ca-gregory', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const timeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  hour: '2-digit',
  minute: '2-digit',
})

function Count({ v, of }: { v: number; of: number }) {
  return (
    <span className='text-xs text-muted-foreground tabular-nums'>
      {' '}
      ({n(v)}/{n(of)})
    </span>
  )
}

function SpreadCell({ s, unit = '' }: { s: Spread; unit?: string }) {
  return (
    <TableCell className='text-right tabular-nums'>
      <span className='font-semibold'>
        {n(s.avg)}
        {unit}
      </span>
      <span className='text-xs text-muted-foreground'>
        {' '}
        / {n(s.median)}
        {unit}
      </span>
    </TableCell>
  )
}

function SummaryRow({ label, s }: { label: React.ReactNode; s: PaSummary }) {
  return (
    <TableRow>
      <TableCell className='font-medium'>{label}</TableCell>
      <TableCell className='text-right tabular-nums'>
        {n(s.count)}
        {s.pending > 0 && (
          <span className='text-xs text-muted-foreground'>
            {' '}
            (รอ {s.pending})
          </span>
        )}
      </TableCell>
      <TableCell className='text-right font-semibold text-red-600 tabular-nums'>
        {pct(s.destroyedPct)}
        <Count v={s.destroyed} of={s.done} />
      </TableCell>
      <TableCell className='text-right tabular-nums'>
        {pct(s.brokeLPct)}
        <Count v={s.brokeL} of={s.done} />
      </TableCell>
      <TableCell className='text-right font-semibold text-green-600 tabular-nums'>
        {pct(s.successPct)}
        <Count v={s.success} of={s.done} />
      </TableCell>
      <SpreadCell s={s.runSuccess} />
      <SpreadCell s={s.runAll} />
      <SpreadCell s={s.run2} />
      <SpreadCell s={s.bars2} />
    </TableRow>
  )
}

function MiniPa({
  candles,
  e,
  lookahead,
}: {
  candles: Candle[]
  e: PaEvent
  lookahead: number
}) {
  const from = Math.max(0, e.index - 1 - BEFORE)
  const to = Math.min(
    candles.length - 1,
    e.index + Math.min(AFTER_MAX, lookahead)
  )
  let hi = Math.max(e.p, e.l)
  let lo = Math.min(e.p, e.l)
  for (let i = from; i <= to; i++) {
    hi = Math.max(hi, candles[i].high)
    lo = Math.min(lo, candles[i].low)
  }
  const W = 240
  const H = 120
  const pad = 6
  const slot = W / (to - from + 1)
  const bodyW = Math.max(1.5, slot * 0.6)
  const y = (p: number) => pad + ((hi - p) / (hi - lo || 1)) * (H - pad * 2)
  const x = (i: number) => (i - from) * slot + slot / 2
  const runBar = e.runIdx >= 0 && e.runIdx <= to ? candles[e.runIdx] : null
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className='h-28 w-full'
      role='img'
      aria-label='แท่งเทียนรอบ PA'
    >
      <rect
        x={(e.index - 1 - from) * slot}
        y={0}
        width={slot * 2}
        height={H}
        className='fill-amber-400/15'
      />
      <line
        x1={x(e.index - 1)}
        x2={W}
        y1={y(e.l)}
        y2={y(e.l)}
        stroke='#94a3b8'
        strokeDasharray='2 3'
        strokeWidth={1}
      />
      <line
        x1={x(e.index)}
        x2={W}
        y1={y(e.p)}
        y2={y(e.p)}
        stroke={P_COLOR}
        strokeDasharray='4 3'
        strokeWidth={1.2}
      />
      {Array.from({ length: to - from + 1 }, (_, k) => {
        const i = from + k
        const c = candles[i]
        const color = c.close >= c.open ? UP : DOWN
        const top = y(Math.max(c.open, c.close))
        const bottom = y(Math.min(c.open, c.close))
        // Faded after the touch of P or the end of the window
        const faded =
          i > e.index + lookahead || (e.touchIdx >= 0 && i > e.touchIdx)
        return (
          <g key={i} opacity={faded ? 0.3 : 1}>
            <line
              x1={x(i)}
              x2={x(i)}
              y1={y(c.high)}
              y2={y(c.low)}
              stroke={color}
              strokeWidth={1}
            />
            <rect
              x={x(i) - bodyW / 2}
              y={top}
              width={bodyW}
              height={Math.max(1, bottom - top)}
              fill={color}
            />
          </g>
        )
      })}
      {runBar && (
        <circle
          cx={x(e.runIdx)}
          cy={y(e.buy ? runBar.high : runBar.low) + (e.buy ? -3 : 3)}
          r={2.5}
          fill='#2563eb'
        />
      )}
      {e.touchIdx >= 0 && e.touchIdx <= to && (
        <circle
          cx={x(e.touchIdx)}
          cy={y(e.p)}
          r={3}
          fill='none'
          stroke={DOWN}
          strokeWidth={1.5}
        />
      )}
    </svg>
  )
}

const FILTERS = ['all', 'buy', 'sell', 'destroyed', 'success'] as const
type Filter = (typeof FILTERS)[number]
const FILTER_LABEL: Record<Filter, string> = {
  all: 'ทั้งหมด',
  buy: 'Buy',
  sell: 'Sell',
  destroyed: 'ถูกทำลาย',
  success: 'สำเร็จ',
}

function PaHistory({
  candles,
  events,
  lookahead,
  tf,
  onPick,
  phaseOf,
}: {
  candles: Candle[]
  events: PaEvent[]
  lookahead: number
  tf: string
  onPick: (index: number) => void
  phaseOf?: (index: number) => PhaseBar | null
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const [page, setPage] = useState(0)
  const list = useMemo(
    () =>
      events
        .filter((e) =>
          filter === 'buy'
            ? e.buy
            : filter === 'sell'
              ? !e.buy
              : filter === 'destroyed'
                ? e.destroyed
                : filter === 'success'
                  ? !e.destroyed && !e.pending
                  : true
        )
        .reverse(),
    [events, filter]
  )
  const pages = Math.max(1, Math.ceil(list.length / PAGE))
  const current = Math.min(page, pages - 1)
  const shown = list.slice(current * PAGE, current * PAGE + PAGE)

  return (
    <div className='flex flex-col gap-3 border-t pt-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <h4 className='text-sm font-semibold'>
          ประวัติ PA กลับตัว · {tf}{' '}
          <span className='font-normal text-muted-foreground'>
            ({n(list.length)} ครั้ง)
          </span>
        </h4>
        <div className='flex flex-wrap gap-2'>
          {FILTERS.map((f) => (
            <Button
              key={f}
              type='button'
              size='sm'
              variant={filter === f ? 'default' : 'outline'}
              aria-pressed={filter === f}
              className='h-7 px-2.5 text-xs'
              onClick={() => {
                setFilter(f)
                setPage(0)
              }}
            >
              {FILTER_LABEL[f]}
            </Button>
          ))}
        </div>
      </div>
      {shown.length === 0 ? (
        <p className='text-sm text-muted-foreground'>ไม่มี PA ที่ตรงเงื่อนไข</p>
      ) : (
        <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'>
          {shown.map((e) => {
            const d = new Date(candles[e.index].server * 1000)
            return (
              <button
                key={e.index}
                type='button'
                onClick={() => onPick(e.index)}
                className='flex flex-col gap-1 rounded-lg border p-2 text-left transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
                title={`ดูแท่งนี้บนกราฟ ${tf}`}
              >
                <div className='flex items-start justify-between gap-2'>
                  <div>
                    <div className='text-sm font-medium'>
                      {dateFmt.format(d)}
                    </div>
                    <div className='text-xs text-muted-foreground'>
                      {tf === 'D1' ? '' : `${timeFmt.format(d)} · `}
                      <span
                        className={e.buy ? 'text-green-600' : 'text-red-600'}
                      >
                        PA {e.buy ? 'Buy' : 'Sell'}
                      </span>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded px-1.5 py-0.5 text-xs font-medium',
                      e.destroyed
                        ? 'bg-red-600/15 text-red-700 dark:text-red-400'
                        : e.pending
                          ? 'bg-muted text-muted-foreground'
                          : 'bg-green-600/15 text-green-700 dark:text-green-400'
                    )}
                  >
                    {e.destroyed
                      ? `✗ แตะ P แท่งที่ ${e.touchIdx - e.index}`
                      : e.pending
                        ? 'รอ'
                        : '✓ สำเร็จ'}
                  </span>
                </div>
                {phaseOf && (
                  <PhaseChip
                    phase={phaseOf(e.index)}
                    prefix='เฟส '
                    className='self-start'
                  />
                )}
                <MiniPa candles={candles} e={e} lookahead={lookahead} />
                <div className='flex justify-between gap-2 text-xs tabular-nums'>
                  <span>วิ่ง {n(e.run)} จุด</span>
                  <span className='text-muted-foreground'>
                    {e.run2 === null
                      ? 'ยังไม่เกิด PA ใหม่'
                      : `ถึง PA ใหม่ ${n(e.run2)} (${e.bars2} แท่ง)`}
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      )}
      <div className='flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground'>
        <span>
          พื้นเหลือง = แท่งคู่ PA · เส้นประส้ม = P (ราคาเปิดแท่งที่ 2) ·
          เส้นประเทา = L (ปลายแท่งคู่) · จุดน้ำเงิน = ไกลสุดก่อนแตะ P · วงแดง =
          แตะ P · แท่งจาง = หลังแตะ P หรือเลยช่วงที่นับ
        </span>
        {pages > 1 && (
          <div className='flex items-center gap-1'>
            <Button
              variant='outline'
              size='icon'
              className='size-7'
              aria-label='หน้าก่อน'
              disabled={current === 0}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeft className='size-4' />
            </Button>
            <span className='tabular-nums'>
              {current + 1} / {pages}
            </span>
            <Button
              variant='outline'
              size='icon'
              className='size-7'
              aria-label='หน้าถัดไป'
              disabled={current >= pages - 1}
              onClick={() => setPage(current + 1)}
            >
              <ChevronRight className='size-4' />
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

export function PaCard({
  settings,
  onSettings,
  stats,
  candles,
  loading,
  onPick,
  phaseOf,
}: {
  settings: PaSettings
  onSettings: (next: Partial<PaSettings>) => void
  stats: PaStats | null
  /** Bars of settings.tf, oldest first */
  candles: Candle[]
  loading: boolean
  onPick: (index: number) => void
  phaseOf?: (index: number) => PhaseBar | null
}) {
  const N = settings.lookahead
  return (
    <Card>
      <CardContent className='flex flex-col gap-3'>
        <div className='flex items-start justify-between gap-3'>
          <div className='min-w-0 flex-1'>
            <h3 className='font-semibold'>สถิติ PA กลับตัว · {settings.tf}</h3>
            <p className='text-sm text-muted-foreground'>
              PA แท่งคู่ทุกครั้งบนกราฟ (กฎข้อ 5): Buy = แท่งแดงยาว
              ตามด้วยแท่งเขียวยาวที่ปิดเหนือไส้บนของแท่งแดง (Sell กลับด้าน)
              เนื้อทั้งสองแท่ง ≥ {settings.bodyAtr} × ATR14 · P =
              ราคาเปิดแท่งที่ 2 · ถูกทำลาย = ราคาย้อนมาแตะ P (ไส้แตะก็นับ) ภายใน{' '}
              {N} แท่ง · วิ่ง = จากราคาปิดแท่งที่ 2 ไปไกลสุดก่อนแตะ P ·
              หน่วยเป็นจุด (point)
            </p>
          </div>
          <Button
            variant='ghost'
            size='sm'
            onClick={() => onSettings(DEFAULT_PA_SETTINGS)}
          >
            <RotateCcw className='size-4' /> ค่าเริ่มต้น
          </Button>
        </div>

        <div className='flex flex-wrap items-center gap-x-4 gap-y-2 text-sm'>
          <div className='flex gap-1' role='group' aria-label='ไทม์เฟรม'>
            {PA_TIMEFRAMES.map((tf) => (
              <Button
                key={tf}
                type='button'
                size='sm'
                variant={settings.tf === tf ? 'default' : 'outline'}
                aria-pressed={settings.tf === tf}
                className='h-8 px-3'
                onClick={() => onSettings({ tf })}
              >
                {tf}
              </Button>
            ))}
          </div>
          <label className='flex items-center gap-2'>
            <HeadTip
              label='เนื้อแท่ง ≥ ATR'
              tip='เนื้อแท่ง (|Close − Open|) ของทั้งสองแท่งต้องยาวอย่างน้อยกี่เท่าของ ATR14 ของไทม์เฟรมนั้น · ค่าเริ่ม 1 ตรงกับกฎ 8 ข้อบนกราฟ'
            />
            <Input
              type='number'
              min={0}
              max={10}
              step={0.1}
              className='h-8 w-20 tabular-nums'
              value={settings.bodyAtr}
              onChange={(e) => {
                const v = Number(e.target.value)
                if (Number.isFinite(v) && v >= 0 && v <= 10)
                  onSettings({ bodyAtr: v })
              }}
            />
          </label>
          <label className='flex items-center gap-2'>
            <HeadTip
              label='ดูไปข้างหน้า (แท่ง)'
              tip='นับการแตะ P และวัดระยะวิ่งภายในกี่แท่งหลัง PA · PA ล่าสุดที่ยังไม่ครบจำนวนแท่งและยังไม่แตะ P นับเป็น "รอ" ไม่คิดใน %'
            />
            <Input
              type='number'
              min={1}
              max={MAX_PA_LOOKAHEAD}
              className='h-8 w-20 tabular-nums'
              value={settings.lookahead}
              onChange={(e) => {
                const v = Math.round(Number(e.target.value))
                if (Number.isFinite(v))
                  onSettings({
                    lookahead: Math.min(MAX_PA_LOOKAHEAD, Math.max(1, v)),
                  })
              }}
            />
          </label>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead />
              <TableHead className='text-right'>
                <HeadTip
                  label='PA'
                  tip='จำนวน PA แท่งคู่ในช่วงเวลาและเฟสที่เลือก · "รอ" = ล่าสุดที่ยังดูไม่ครบจำนวนแท่งและยังไม่แตะ P'
                />
              </TableHead>
              <TableHead className='text-right'>
                <HeadTip
                  label='ถูกทำลาย'
                  tip={`ราคาย้อนกลับมาแตะ P (Buy: Low ≤ P · Sell: High ≥ P) ภายใน ${N} แท่ง ÷ PA ที่จบแล้ว`}
                />
              </TableHead>
              <TableHead className='text-right'>
                <HeadTip
                  label='หลุด L'
                  tip={`ราคาเลยปลายของแท่งคู่ (Buy: ต่ำกว่า Low ต่ำสุดของสองแท่ง · Sell: สูงกว่า High สูงสุด) ภายใน ${N} แท่ง = โครงสร้างพังจริง`}
                />
              </TableHead>
              <TableHead className='text-right'>
                <HeadTip label='สำเร็จ' tip={`ครบ ${N} แท่งแล้วยังไม่แตะ P`} />
              </TableHead>
              <TableHead className='text-right'>
                <HeadTip
                  label='วิ่ง (สำเร็จ)'
                  tip='เฉลี่ย / median ของ PA ที่สำเร็จ: จุดจากราคาปิดแท่งที่ 2 ถึง High สูงสุด (Sell: Low ต่ำสุด) ภายในช่วงที่นับ'
                />
              </TableHead>
              <TableHead className='text-right'>
                <HeadTip
                  label='วิ่ง (ทั้งหมด)'
                  tip='เฉลี่ย / median ของ PA ที่จบแล้วทุกตัว รวมตัวที่ถูกทำลาย (วัดถึงก่อนแท่งที่แตะ P ไม่นับแท่งนั้นเพราะไม่รู้ว่า High เกิดก่อนหรือหลังแตะ)'
                />
              </TableHead>
              <TableHead className='text-right'>
                <HeadTip
                  label='วิ่งจนเกิด PA ใหม่'
                  tip='เฉลี่ย / median: จากราคาปิดแท่งที่ 2 ไปไกลสุดจนถึง PA ฝั่งตรงข้ามตัวถัดไป (Buy → PA Sell) ไม่สนการแตะ P'
                />
              </TableHead>
              <TableHead className='text-right'>
                <HeadTip
                  label='แท่งจนเกิด PA ใหม่'
                  tip='เฉลี่ย / median จำนวนแท่งจาก PA นี้ถึง PA ฝั่งตรงข้ามตัวถัดไป'
                />
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading || !stats ? (
              <TableRow>
                <TableCell colSpan={9}>
                  <Skeleton className='h-16 w-full' />
                </TableCell>
              </TableRow>
            ) : (
              <>
                <SummaryRow
                  label={<span className='text-green-600'>Buy</span>}
                  s={stats.buy}
                />
                <SummaryRow
                  label={<span className='text-red-600'>Sell</span>}
                  s={stats.sell}
                />
                <SummaryRow label='รวม' s={stats.all} />
              </>
            )}
          </TableBody>
        </Table>
        <p className='text-xs text-muted-foreground'>
          ตัวเลขวิ่ง = เฉลี่ย / median · % = ของ PA ที่จบแล้ว (ไม่นับ
          &quot;รอ&quot;) · คลิกการ์ดด้านล่างเพื่อเปิดแท่งนั้นบนกราฟ{' '}
          {settings.tf}
        </p>

        {stats && !loading && (
          <PaHistory
            key={`${settings.tf}-${settings.bodyAtr}-${N}`}
            candles={candles}
            events={stats.events}
            lookahead={N}
            tf={settings.tf}
            onPick={onPick}
            phaseOf={phaseOf}
          />
        )}
      </CardContent>
    </Card>
  )
}
