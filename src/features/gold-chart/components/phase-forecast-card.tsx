import { useMemo, useState } from 'react'
import { Check, HelpCircle, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { useCandles } from '../data/queries'
import { type CacheVersion } from '../lib/candle-cache'
import { type Candle, type Timeframe } from '../lib/candles'
import {
  backtest,
  buildSeries,
  type Forecast,
  FORECAST_TFS,
  type ForecastTf,
  forecastAt,
  HIGHER_TF,
  higherTrend,
  isForecastTf,
  MIN_SAMPLE,
  type Odds,
  type PhaseKey,
  phaseLabels,
} from '../lib/phase-forecast'
import { type PhaseBar, type PhaseParams, phaseColor } from '../lib/phases'
import { type PhaseMode } from '../lib/stats-scope'
import { PhaseChip } from './phase-chip'

export const FORECAST_STORAGE_KEY = 'gold-chart.forecast'
type ForecastSettings = { show: boolean; mode: PhaseMode }

function loadSettings(): ForecastSettings {
  try {
    const s = JSON.parse(localStorage.getItem(FORECAST_STORAGE_KEY) ?? '{}')
    return {
      show: s.show ?? true,
      mode: s.mode === 'hindsight' ? 'hindsight' : 'known',
    }
  } catch {
    return { show: true, mode: 'known' }
  }
}

const keyBar = (key: PhaseKey): PhaseBar => {
  if (key === 'consolidation') return { phase: 'consolidation', dir: 0 }
  const [phase, d] = key.split('-') as [PhaseBar['phase'], string]
  return { phase, dir: d === 'up' ? 1 : -1 }
}

const num = (v: number) => Math.round(v).toLocaleString('en-US')
const signed = (v: number) =>
  `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v))}`
const pct = (v: number) => `${Math.round(v)}%`

/** Broker time as YYYY-MM-DD HH:mm */
const brokerTime = (t: number) =>
  new Date(t * 1000).toISOString().slice(0, 16).replace('T', ' ')

type TfResult = {
  tf: ForecastTf
  loading: boolean
  latest: Forecast | null
  test: ReturnType<typeof backtest>
  series: ReturnType<typeof buildSeries> | null
}

/**
 * "What phase comes next" card above the chart (agreed 2026-12-16): one row per TF
 * with the current phase and the most likely next one, and the odds, reasons and
 * backtest of the TF on the chart (at the selected bar, else the newest).
 */
export function PhaseForecastCard({
  symbol,
  version,
  tf,
  point,
  params,
  selected,
  onPickTf,
}: {
  symbol: string | null
  version: CacheVersion
  tf: Timeframe
  point: number
  params: PhaseParams
  selected: number | null
  onPickTf: (tf: Timeframe) => void
}) {
  const [settings, setSettings] = useState(loadSettings)
  const update = (next: Partial<ForecastSettings>) =>
    setSettings((cur) => {
      const merged = { ...cur, ...next }
      localStorage.setItem(FORECAST_STORAGE_KEY, JSON.stringify(merged))
      return merged
    })
  const on = settings.show && !!symbol
  const sym = on ? symbol : null
  // Same queries (and cache) as the chart, so the chart's TF is not loaded twice
  const q = {
    M15: useCandles(sym, 'M15', version),
    H1: useCandles(sym, 'H1', version),
    H4: useCandles(sym, 'H4', version),
    D1: useCandles(sym, 'D1', version),
    W1: useCandles(sym, 'W1', version),
    MN1: useCandles(sym, 'MN1', version),
  } satisfies Record<Timeframe, { data?: Candle[]; isLoading: boolean }>

  const mode = settings.mode
  const labels = useMemo(() => {
    const out: Partial<Record<Timeframe, PhaseBar[]>> = {}
    if (!on) return out
    for (const t of Object.keys(q) as Timeframe[]) {
      const data = q[t].data
      if (data?.length) out[t] = phaseLabels(data, mode, params)
    }
    return out
    // Recompute when any series arrives or the mode/params change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    on,
    mode,
    params,
    q.M15.data,
    q.H1.data,
    q.H4.data,
    q.D1.data,
    q.W1.data,
    q.MN1.data,
  ])

  const results = useMemo<TfResult[]>(
    () =>
      FORECAST_TFS.map((t) => {
        const data = q[t].data
        const lab = labels[t]
        if (!data?.length || !lab)
          return {
            tf: t,
            loading: on && (q[t].isLoading || !!data?.length),
            latest: null,
            test: null,
            series: null,
          }
        const h = HIGHER_TF[t]
        const hData = q[h].data
        const hLab = labels[h]
        const trend =
          hData?.length && hLab ? higherTrend(hData, hLab, h, mode) : null
        const series = buildSeries(data, lab, point, t, trend)
        return {
          tf: t,
          loading: false,
          latest: forecastAt(series, data.length - 1),
          test: backtest(series),
          series,
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [labels, point, mode, on]
  )

  const current = isForecastTf(tf) ? results.find((r) => r.tf === tf) : null
  const atSelected =
    current?.series &&
    selected !== null &&
    selected < current.series.bars.length - 1
      ? forecastAt(current.series, selected)
      : null
  const detail = atSelected ?? current?.latest ?? null

  return (
    <Card className='gap-3 py-4'>
      <CardContent className='flex flex-col gap-3 px-4'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div className='flex items-center gap-2'>
            <h3 className='font-semibold'>ทำนายเฟสถัดไป</h3>
            <Tooltip>
              <TooltipTrigger aria-label='วิธีคิด'>
                <HelpCircle className='size-4 text-muted-foreground' />
              </TooltipTrigger>
              <TooltipContent className='max-w-xs'>
                ตัดแท่งเป็นช่วงเฟส (Price Delivery)
                แล้วนับว่าในอดีตเฟสแบบเดียวกันจบแล้วต่อด้วยเฟสอะไรกี่ %
                นับเฉพาะช่วงที่จบก่อนแท่งนั้น จึงไม่ใช้ข้อมูลอนาคต
                เป็นโอกาสจากประวัติ ไม่ใช่สิ่งที่จะเกิดแน่นอน
              </TooltipContent>
            </Tooltip>
          </div>
          <div className='flex flex-wrap items-center gap-3'>
            {on && (
              <div className='flex gap-1'>
                {(['known', 'hindsight'] as const).map((m) => (
                  <Button
                    key={m}
                    type='button'
                    size='sm'
                    variant={mode === m ? 'default' : 'outline'}
                    aria-pressed={mode === m}
                    className='h-7 px-2 text-xs'
                    title={
                      m === 'known'
                        ? 'เฟสตามที่เห็นตอนแท่งนั้นปิด (ไม่มองอนาคต) ตรงกับที่เห็นสดๆ'
                        : 'เฟสแบบสีบนกราฟ (รู้แท่งหลังแล้ว) % จะดูแม่นเกินจริง'
                    }
                    onClick={() => update({ mode: m })}
                  >
                    {m === 'known' ? 'รู้ ณ ตอนนั้น' : 'Hindsight'}
                  </Button>
                ))}
              </div>
            )}
            <div className='flex items-center gap-2'>
              <Switch
                id='show-forecast'
                checked={settings.show}
                onCheckedChange={(v) => update({ show: v })}
              />
              <Label htmlFor='show-forecast' className='text-sm font-normal'>
                ทำนายเฟส
              </Label>
            </div>
          </div>
        </div>

        {on && (
          <>
            <div className='overflow-x-auto'>
              <table className='w-full text-sm'>
                <thead className='text-xs text-muted-foreground'>
                  <tr className='border-b text-left'>
                    <th className='py-1.5 pe-3 font-normal'>TF</th>
                    <th className='py-1.5 pe-3 font-normal'>เฟสตอนนี้</th>
                    <th className='py-1.5 pe-3 font-normal'>
                      <HeadTip tip='จำนวนแท่งของเฟสนี้จนถึงแท่งล่าสุด (ค่ากลางของเฟสแบบนี้ในอดีต)'>
                        มาแล้ว (ปกติ)
                      </HeadTip>
                    </th>
                    <th className='py-1.5 pe-3 font-normal'>น่าจะต่อด้วย</th>
                    <th className='py-1.5 font-normal'>
                      <HeadTip tip='เอา 70% แรกของประวัติมานับ % แล้วทายเฟสถัดไปของ 30% หลัง เทียบกับการเดาสุ่มจากเฟสที่เคยเกิด'>
                        ทายถูกย้อนหลัง
                      </HeadTip>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r) => {
                    const top = r.latest?.base.outcomes[0]
                    return (
                      <tr
                        key={r.tf}
                        onClick={() => onPickTf(r.tf)}
                        className={cn(
                          'cursor-pointer border-b last:border-0 hover:bg-muted/50',
                          r.tf === tf && 'bg-muted'
                        )}
                      >
                        <td className='py-1.5 pe-3 font-medium'>{r.tf}</td>
                        {r.latest ? (
                          <>
                            <td className='py-1.5 pe-3'>
                              <PhaseChip phase={keyBar(r.latest.key)} />
                            </td>
                            <td className='py-1.5 pe-3 tabular-nums'>
                              {r.latest.barsSoFar}
                              {r.latest.usualBars !== null &&
                                ` (${num(r.latest.usualBars)})`}
                            </td>
                            <td className='py-1.5 pe-3'>
                              {top ? (
                                <span className='inline-flex items-center gap-1.5'>
                                  <PhaseChip phase={keyBar(top.key)} />
                                  <span className='font-semibold tabular-nums'>
                                    {pct(top.pct)}
                                  </span>
                                </span>
                              ) : (
                                <span className='text-muted-foreground'>–</span>
                              )}
                            </td>
                            <td className='py-1.5 tabular-nums'>
                              {r.test ? (
                                <span
                                  className={cn(
                                    r.test.accuracy - r.test.random < 5 &&
                                      'text-muted-foreground'
                                  )}
                                >
                                  {pct(r.test.accuracy)}{' '}
                                  <span className='text-xs text-muted-foreground'>
                                    (สุ่ม {pct(r.test.random)})
                                  </span>
                                </span>
                              ) : (
                                '–'
                              )}
                            </td>
                          </>
                        ) : (
                          <td colSpan={4} className='py-1.5'>
                            {r.loading ? (
                              <Skeleton className='h-5 w-48' />
                            ) : (
                              <span className='text-muted-foreground'>
                                ไม่มีแท่ง
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {!isForecastTf(tf) && (
              <p className='text-sm text-muted-foreground'>
                {tf} มีแท่งน้อยเกินจะนับ % ได้ คลิก TF ในตารางเพื่อดูรายละเอียด
              </p>
            )}
            {current && detail && current.series && (
              <ForecastDetail
                tf={current.tf}
                forecast={detail}
                time={current.series.bars[detail.index].server}
                isPast={!!atSelected}
              />
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}

function HeadTip({
  tip,
  children,
}: {
  tip: string
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger className='cursor-help underline decoration-dotted underline-offset-4'>
        {children}
      </TooltipTrigger>
      <TooltipContent className='max-w-xs'>{tip}</TooltipContent>
    </Tooltip>
  )
}

function ForecastDetail({
  tf,
  forecast: f,
  time,
  isPast,
}: {
  tf: ForecastTf
  forecast: Forecast
  time: number
  isPast: boolean
}) {
  const top = f.base.outcomes[0]
  return (
    <div className='flex flex-col gap-3 rounded-lg border p-3'>
      <div className='flex flex-wrap items-center gap-2 text-sm'>
        <span className='font-medium'>{tf}</span>
        <span className='text-muted-foreground'>
          {isPast
            ? `ณ แท่งที่เลือก ${brokerTime(time)} (เวลาโบรก)`
            : 'ณ แท่งล่าสุด'}
        </span>
        <PhaseChip phase={keyBar(f.key)} />
        <span className='text-muted-foreground'>
          มาแล้ว {f.barsSoFar} แท่ง
          {f.usualBars !== null && ` · ปกติ ${num(f.usualBars)} แท่ง`}
        </span>
        {isPast && f.actual && top && (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs',
              top.key === f.actual
                ? 'bg-green-500/15 text-green-700 dark:text-green-400'
                : 'bg-red-500/15 text-red-700 dark:text-red-400'
            )}
          >
            {top.key === f.actual ? (
              <Check className='size-3' />
            ) : (
              <X className='size-3' />
            )}
            เกิดจริง:
            <PhaseChip phase={keyBar(f.actual)} className='px-1 py-0' />
          </span>
        )}
        {isPast && !f.actual && (
          <span className='text-xs text-muted-foreground'>เฟสนี้ยังไม่จบ</span>
        )}
      </div>

      {f.base.n === 0 ? (
        <p className='text-sm text-muted-foreground'>
          ยังไม่เคยมีเฟสแบบนี้จบก่อนแท่งนี้ จึงยังนับ % ไม่ได้
        </p>
      ) : (
        <OddsBars odds={f.base} />
      )}

      {f.reasons.length > 0 && f.base.n > 0 && (
        <div className='flex flex-col gap-1.5'>
          <div className='text-xs font-medium text-muted-foreground'>
            เหตุผลประกอบ (เทียบกับทุกกรณี {pct(top?.pct ?? 0)})
          </div>
          <ul className='flex flex-col gap-1 text-sm'>
            {f.reasons.map((r) => (
              <ReasonLine
                key={r.kind}
                label={r.label}
                odds={r.odds}
                base={f.base}
              />
            ))}
          </ul>
        </div>
      )}
      <p className='text-xs text-muted-foreground'>
        % จากเฟสแบบเดียวกัน {num(f.base.n)} ครั้งในอดีต
        ไม่ใช่สิ่งที่จะเกิดแน่นอน · จุด = point (0.01)
      </p>
    </div>
  )
}

function OddsBars({ odds }: { odds: Odds }) {
  return (
    <div className='flex flex-col gap-1.5'>
      {odds.outcomes.map((o) => {
        const bar = keyBar(o.key)
        return (
          <div
            key={o.key}
            className='grid grid-cols-[9rem_1fr_3rem] items-center gap-2 text-sm sm:grid-cols-[9rem_1fr_3rem_18rem]'
          >
            <PhaseChip phase={bar} />
            <div className='h-2.5 overflow-hidden rounded bg-muted'>
              <div
                className='h-full rounded'
                style={{ width: `${o.pct}%`, backgroundColor: phaseColor(bar) }}
              />
            </div>
            <span className='text-right font-semibold tabular-nums'>
              {pct(o.pct)}
            </span>
            <span className='col-span-3 text-xs text-muted-foreground tabular-nums sm:col-span-1'>
              {o.n} ครั้ง · ยาว ~{num(o.bars)} แท่ง · สุทธิ {signed(o.move)} จุด
              · กรอบ {num(o.range)} จุด
            </span>
          </div>
        )
      })}
    </div>
  )
}

function ReasonLine({
  label,
  odds,
  base,
}: {
  label: string
  odds: Odds
  base: Odds
}) {
  const top = odds.outcomes[0]
  if (!top)
    return (
      <li className='text-muted-foreground'>{label}: ยังไม่เคยเกิดในอดีต</li>
    )
  const before = base.outcomes.find((o) => o.key === top.key)?.pct ?? 0
  const diff = top.pct - before
  return (
    <li className='flex flex-wrap items-center gap-1.5'>
      <span>{label}</span>
      <span className='text-muted-foreground'>({num(odds.n)} ครั้ง)</span>
      <span>→</span>
      <PhaseChip phase={keyBar(top.key)} />
      <span className='font-semibold tabular-nums'>{pct(top.pct)}</span>
      {Math.abs(diff) >= 1 && (
        <span
          className={cn(
            'text-xs tabular-nums',
            diff > 0 ? 'text-green-600' : 'text-red-600'
          )}
        >
          ({diff > 0 ? '+' : '−'}
          {Math.round(Math.abs(diff))}% จากทุกกรณี)
        </span>
      )}
      {odds.n < MIN_SAMPLE && (
        <span className='rounded bg-amber-500/15 px-1.5 py-0.5 text-xs text-amber-700 dark:text-amber-400'>
          ข้อมูลน้อย
        </span>
      )}
    </li>
  )
}
