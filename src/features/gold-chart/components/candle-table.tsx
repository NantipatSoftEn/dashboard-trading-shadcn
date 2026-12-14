import { useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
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
import {
  type CandleRow,
  formatBarTime,
  PATTERN_INFO,
  phaseLabel,
  SESSION_INFO,
  type Timeframe,
  type TimeMode,
} from '../lib/candles'
import { PHASE_INFO, phaseColor } from '../lib/phases'
import { type Setup } from '../lib/setups'

export const PAGE_SIZE = 50

type CandleTableProps = {
  /** Filtered rows, newest first */
  rows: CandleRow[]
  tf: Timeframe
  mode: TimeMode
  digits: number
  page: number
  onPage: (page: number) => void
  selectedIndex: number | null
  onRowClick: (index: number) => void
  /** 8-rule setups by entry bar; the column shows when given */
  setupAt?: Map<number, Setup>
  /** Shows the "เกิน SD" column */
  showSd?: boolean
}

const pts = (v: number) => v.toFixed(0)

/** "+0.12", "-0.05", "0.00" (no "-0.00") */
function formatChange(v: number | null) {
  if (v === null) return '–'
  const s = v.toFixed(2)
  if (Number(s) === 0) return '0.00'
  return v > 0 ? `+${s}` : s
}

function Head({ children, tip }: { children: React.ReactNode; tip?: string }) {
  if (!tip) return <TableHead className='text-end'>{children}</TableHead>
  return (
    <TableHead className='text-end'>
      <Tooltip>
        <TooltipTrigger className='cursor-help underline decoration-dotted underline-offset-4'>
          {children}
        </TooltipTrigger>
        <TooltipContent>{tip}</TooltipContent>
      </Tooltip>
    </TableHead>
  )
}

function SetupBadge({ setup }: { setup: Setup | undefined }) {
  if (!setup) return null
  const buy = setup.side === 'buy'
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] whitespace-nowrap',
        buy
          ? 'border-blue-600/40 text-blue-700 dark:text-blue-400'
          : 'border-pink-600/40 text-pink-700 dark:text-pink-400'
      )}
    >
      {buy ? 'Buy' : 'Sell'}
      <span
        className={cn(
          setup.outcome === 'tp' && 'text-green-700 dark:text-green-400',
          setup.outcome === 'sl' && 'text-red-700 dark:text-red-400',
          setup.outcome === 'open' && 'text-muted-foreground'
        )}
      >
        {setup.outcome === 'tp' ? 'TP' : setup.outcome === 'sl' ? 'SL' : 'รอ'}{' '}
        {setup.points >= 0 ? '+' : ''}
        {setup.points.toFixed(0)}
      </span>
    </span>
  )
}

export function CandleTable({
  rows,
  tf,
  mode,
  digits,
  page,
  onPage,
  selectedIndex,
  onRowClick,
  setupAt,
  showSd,
}: CandleTableProps) {
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const shown = rows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)
  const selectedRef = useRef<HTMLTableRowElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)

  // Bring the selected row into view inside the table's own scroll box only.
  // (scrollIntoView would also scroll the page, jumping away from the chart.)
  useEffect(() => {
    const box = boxRef.current
    const row = selectedRef.current
    if (!box || !row) return
    const head = box.querySelector('thead')?.offsetHeight ?? 0
    const b = box.getBoundingClientRect()
    const r = row.getBoundingClientRect()
    if (r.top < b.top + head) box.scrollTop -= b.top + head - r.top
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom
  }, [selectedIndex, current])

  return (
    <div className='flex flex-col gap-3'>
      <div
        ref={boxRef}
        className='max-h-[640px] overflow-auto rounded-md border'
      >
        <Table>
          <TableHeader className='sticky top-0 z-10 bg-background'>
            <TableRow>
              <TableHead>
                {mode === 'thai' ? 'เวลา (ไทย)' : 'เวลา (server)'}
              </TableHead>
              <Head>Open</Head>
              <Head>High</Head>
              <Head>Low</Head>
              <Head>Close</Head>
              <Head tip='High − Low เป็น points'>Range</Head>
              <Head tip='|Close − Open| เป็น points'>Body</Head>
              <Head tip='High − max(Open, Close) เป็น points และ % ของ range'>
                ไส้บน
              </Head>
              <Head tip='min(Open, Close) − Low เป็น points และ % ของ range'>
                ไส้ล่าง
              </Head>
              <Head tip='Close เทียบกับ Close ของแท่งก่อนหน้า'>%</Head>
              <Head tip='จำนวน tick ในแท่ง (Tick volume ของ MT5)'>Vol</Head>
              <Head tip='Spread ตอนเปิดแท่ง เป็น points'>Spread</Head>
              {setupAt && (
                <TableHead>
                  <Tooltip>
                    <TooltipTrigger className='cursor-help underline decoration-dotted underline-offset-4'>
                      กฎ 8 ข้อ
                    </TooltipTrigger>
                    <TooltipContent>
                      แท่งที่ครบ 8 ข้อ (แท่งเข้าออเดอร์) ผลถึง TP/SL
                      และจุดที่ได้
                    </TooltipContent>
                  </Tooltip>
                </TableHead>
              )}
              <TableHead>Phase</TableHead>
              {showSd && (
                <TableHead>
                  <Tooltip>
                    <TooltipTrigger className='cursor-help underline decoration-dotted underline-offset-4'>
                      เกิน SD
                    </TooltipTrigger>
                    <TooltipContent>
                      High ทะลุ +3 SD หรือ Low ทะลุ −3 SD ของค่าเฉลี่ยในแท่งนั้น
                    </TooltipContent>
                  </Tooltip>
                </TableHead>
              )}
              <TableHead>Session</TableHead>
              <TableHead>รูปแบบ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={15 + (setupAt ? 1 : 0) + (showSd ? 1 : 0)}
                  className='h-24 text-center text-muted-foreground'
                >
                  ไม่มีแท่งที่ตรงกับตัวกรอง
                </TableCell>
              </TableRow>
            ) : (
              shown.map((r) => {
                const selected = r.index === selectedIndex
                const pct = (v: number) =>
                  r.range > 0 ? ` (${Math.round((v / r.range) * 100)}%)` : ''
                return (
                  <TableRow
                    key={r.index}
                    ref={selected ? selectedRef : undefined}
                    data-state={selected ? 'selected' : undefined}
                    className={cn(
                      'cursor-pointer tabular-nums',
                      selected && 'bg-amber-500/15 hover:bg-amber-500/20'
                    )}
                    onClick={() => onRowClick(r.index)}
                  >
                    <TableCell className='whitespace-nowrap'>
                      <span
                        className={cn(
                          'me-2 inline-block size-2 rounded-full',
                          r.direction === 'up'
                            ? 'bg-green-600'
                            : r.direction === 'down'
                              ? 'bg-red-600'
                              : 'bg-muted-foreground'
                        )}
                      />
                      {formatBarTime(r.display, tf, mode)}
                    </TableCell>
                    <TableCell className='text-end'>
                      {r.open.toFixed(digits)}
                    </TableCell>
                    <TableCell className='text-end'>
                      {r.high.toFixed(digits)}
                    </TableCell>
                    <TableCell className='text-end'>
                      {r.low.toFixed(digits)}
                    </TableCell>
                    <TableCell className='text-end font-medium'>
                      {r.close.toFixed(digits)}
                    </TableCell>
                    <TableCell className='text-end'>{pts(r.range)}</TableCell>
                    <TableCell className='text-end'>{pts(r.body)}</TableCell>
                    <TableCell className='text-end whitespace-nowrap'>
                      {pts(r.upperWick)}
                      <span className='text-xs text-muted-foreground'>
                        {pct(r.upperWick)}
                      </span>
                    </TableCell>
                    <TableCell className='text-end whitespace-nowrap'>
                      {pts(r.lowerWick)}
                      <span className='text-xs text-muted-foreground'>
                        {pct(r.lowerWick)}
                      </span>
                    </TableCell>
                    <TableCell
                      className={cn(
                        'text-end',
                        r.changePct !== null &&
                          r.changePct > 0 &&
                          'text-green-600',
                        r.changePct !== null &&
                          r.changePct < 0 &&
                          'text-red-600'
                      )}
                    >
                      {formatChange(r.changePct)}
                    </TableCell>
                    <TableCell className='text-end'>
                      {r.volume.toLocaleString('en-US')}
                    </TableCell>
                    <TableCell className='text-end'>{r.spread}</TableCell>
                    {setupAt && (
                      <TableCell>
                        <SetupBadge setup={setupAt.get(r.index)} />
                      </TableCell>
                    )}
                    <TableCell>
                      {r.phase && (
                        <span
                          title={phaseLabel(r.phase)}
                          className='inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] whitespace-nowrap'
                          style={{
                            backgroundColor: `${phaseColor(r.phase)}26`,
                          }}
                        >
                          {PHASE_INFO[r.phase.phase].label}
                          {r.phase.dir !== 0 && (
                            <span
                              className={
                                r.phase.dir > 0
                                  ? 'text-green-700 dark:text-green-400'
                                  : 'text-red-700 dark:text-red-400'
                              }
                            >
                              {r.phase.dir > 0 ? '▲' : '▼'}
                            </span>
                          )}
                        </span>
                      )}
                    </TableCell>
                    {showSd && (
                      <TableCell>
                        {r.sdExtreme === 1 && (
                          <span className='rounded border border-orange-600/50 px-1.5 py-0.5 text-[11px] whitespace-nowrap text-orange-700 dark:text-orange-400'>
                            +3 SD ▲
                          </span>
                        )}
                        {r.sdExtreme === -1 && (
                          <span className='rounded border border-orange-600/50 px-1.5 py-0.5 text-[11px] whitespace-nowrap text-orange-700 dark:text-orange-400'>
                            −3 SD ▼
                          </span>
                        )}
                      </TableCell>
                    )}
                    <TableCell>
                      <div className='flex gap-1'>
                        {r.sessions.map((s) => (
                          <span
                            key={s}
                            className='rounded px-1.5 py-0.5 text-[11px] font-medium text-white'
                            style={{ backgroundColor: SESSION_INFO[s].color }}
                          >
                            {SESSION_INFO[s].label}
                          </span>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className='flex min-w-36 flex-wrap gap-1'>
                        {r.patterns.map((p) => (
                          <span
                            key={p}
                            title={PATTERN_INFO[p].rule}
                            className={cn(
                              'rounded border px-1.5 py-0.5 text-[11px] whitespace-nowrap',
                              PATTERN_INFO[p].tone === 'up' &&
                                'border-green-600/40 text-green-700 dark:text-green-400',
                              PATTERN_INFO[p].tone === 'down' &&
                                'border-red-600/40 text-red-700 dark:text-red-400'
                            )}
                          >
                            {PATTERN_INFO[p].short}
                          </span>
                        ))}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      <div className='flex items-center justify-between gap-2 text-sm text-muted-foreground'>
        <span>
          {rows.length.toLocaleString('en-US')} แท่ง · หน้า {current + 1} /{' '}
          {pages}
        </span>
        <div className='flex gap-2'>
          <Button
            variant='outline'
            size='sm'
            disabled={current === 0}
            onClick={() => onPage(current - 1)}
          >
            <ChevronLeft className='size-4' /> ใหม่กว่า
          </Button>
          <Button
            variant='outline'
            size='sm'
            disabled={current >= pages - 1}
            onClick={() => onPage(current + 1)}
          >
            เก่ากว่า <ChevronRight className='size-4' />
          </Button>
        </div>
      </div>
    </div>
  )
}
