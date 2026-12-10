import { getRouteApi } from '@tanstack/react-router'
import { AlertTriangle, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { useSelectedAccount } from '@/features/accounts/data/selected-account'
import { formatLots } from '@/features/trades/lib/format'
import { LossChart } from './components/loss-chart'
import { NumberField } from './components/number-field'
import { StepTable } from './components/step-table'
import { formatPoints, formatUsd } from './lib/format'
import {
  calculateLots,
  DEFAULTS,
  drawdownLevel,
  estimateTarget,
  formatCuts,
  parseCuts,
  type Cut,
  type DrawdownLevel,
} from './lib/lot'
import { buildLotSummary } from './lib/summary'

const route = getRouteApi('/_authenticated/lot-calculator/')

const FALLBACK_CAPITAL = 1000

export function LotCalculator() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const { account } = useSelectedAccount()

  const balance = account?.balance ?? null
  const capital = search.capital ?? balance ?? FALLBACK_CAPITAL
  const inputs = {
    capital,
    divisor: search.divisor ?? DEFAULTS.divisor,
    orders: search.orders ?? DEFAULTS.orders,
    drag: search.drag ?? DEFAULTS.drag,
    gap: search.gap ?? DEFAULTS.gap,
  }
  const ddPct = search.dd ?? DEFAULTS.maxDrawdownPct
  const ddLimit = (capital * ddPct) / 100
  const maxLossPct = search.maxLoss ?? DEFAULTS.maxLossPct
  const maxLossLimit = (capital * maxLossPct) / 100
  const pointsPerDay = search.ppd ?? DEFAULTS.pointsPerDay
  const targetPct = search.target ?? DEFAULTS.targetPct
  const result = calculateLots(
    { ...inputs, cuts: parseCuts(search.cuts) },
    ddLimit
  )
  const ddDistance = result.ddDistance
  const dragLevel = drawdownLevel(result.lossAtDrag, ddLimit)
  const cutOver = result.cutLossAtDrag > maxLossLimit + 1e-9
  const estimate = estimateTarget({
    capital,
    totalLot: result.totalLot,
    pointsPerDay,
    targetPct,
    cutLoss: result.cutLossAtDrag,
    start: thaiToday(),
  })

  const set = (
    key: keyof typeof inputs | 'dd' | 'maxLoss' | 'ppd' | 'target',
    value: number
  ) =>
    navigate({
      search: (prev) => ({ ...prev, [key]: value }),
      replace: true,
    })

  const setCuts = (cuts: Cut[]) =>
    navigate({
      search: (prev) => ({ ...prev, cuts: formatCuts(cuts) }),
      replace: true,
    })

  const capitalHint =
    search.capital !== undefined
      ? balance !== null
        ? `Balance บัญชีที่เลือก ${formatUsd(balance)}`
        : undefined
      : balance !== null
        ? 'ดึงจาก Balance ของบัญชีที่เลือก'
        : 'ยังไม่มีบัญชี ใช้ค่าตัวอย่าง'

  const copySummary = async () => {
    const text = buildLotSummary({
      ...inputs,
      cuts: result.cuts,
      ddPct,
      maxLossPct,
      pointsPerDay,
      targetPct,
      balance,
      capitalTyped: search.capital !== undefined,
      now: new Date(),
    })
    try {
      await navigator.clipboard.writeText(text)
      toast.success('คัดลอกแล้ว')
    } catch {
      toast.error('คัดลอกไม่สำเร็จ เบราว์เซอร์ไม่อนุญาตให้เข้าถึง clipboard')
    }
  }

  const wipeout = result.wipeoutDistance
  const lossAtDragPct = capital > 0 ? (result.lossAtDrag / capital) * 100 : 0

  return (
    <>
      <Header fixed>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      <Main className='flex flex-1 flex-col gap-4 sm:gap-6'>
        <div className='flex flex-wrap items-start justify-between gap-2'>
          <div>
            <h2 className='text-2xl font-bold tracking-tight'>คำนวณ Lot</h2>
            <p className='text-sm text-muted-foreground'>
              ทองคำ (XAUUSD) 1 lot ขยับ 1 point = $1 ·
              จำลองราคาวิ่งสวนแล้วเปิดไม้เพิ่มตามระยะห่าง
            </p>
          </div>
          <Button variant='outline' onClick={copySummary}>
            <Copy />
            คัดลอกข้อมูล
          </Button>
        </div>

        <Card className='gap-4'>
          <CardHeader>
            <CardTitle className='text-lg'>ตั้งค่า</CardTitle>
          </CardHeader>
          <CardContent className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7'>
            <NumberField
              id='capital'
              label='ทุน ($)'
              hint={capitalHint}
              value={capital}
              step={100}
              onChange={(v) => set('capital', v)}
            />
            <NumberField
              id='divisor'
              label='จำนวน point ที่หาร'
              hint='ทุน ÷ point = lot ทั้งหมด'
              value={inputs.divisor}
              step={500}
              onChange={(v) => set('divisor', v)}
            />
            <NumberField
              id='orders'
              label='จำนวนไม้'
              hint='แบ่ง lot เท่ากันทุกไม้'
              value={inputs.orders}
              step={1}
              integer
              onChange={(v) => set('orders', v)}
            />
            <NumberField
              id='drag'
              label='ระยะโดนลาก (point)'
              hint='ราคาวิ่งสวนไม้แรกกี่ point'
              value={inputs.drag}
              step={500}
              onChange={(v) => set('drag', v)}
            />
            <NumberField
              id='gap'
              label='ระยะห่างแต่ละไม้ (point)'
              hint='เปิดไม้ถัดไปทุกกี่ point'
              value={inputs.gap}
              step={500}
              onChange={(v) => set('gap', v)}
            />
            <NumberField
              id='dd'
              label='Drawdown สูงสุด (%)'
              hint={`= ${formatUsd(ddLimit)} ของทุน`}
              value={ddPct}
              step={5}
              onChange={(v) => set('dd', Math.min(100, v))}
            />
            <NumberField
              id='maxLoss'
              label='Max loss (%)'
              hint={`= ${formatUsd(maxLossLimit)} ที่ยอมตัดขาดทุนได้`}
              value={maxLossPct}
              step={1}
              onChange={(v) => set('maxLoss', Math.min(100, v))}
            />
          </CardContent>
        </Card>

        {result.lotPerOrder === 0 && (
          <Alert variant='destructive'>
            <AlertTriangle />
            <AlertDescription>
              Lot ต่อไม้ต่ำกว่า 0.01 ซึ่ง MT5 ส่งไม่ได้ ลองเพิ่มทุน ลดจำนวน
              point ที่หาร หรือลดจำนวนไม้
            </AlertDescription>
          </Alert>
        )}
        {dragLevel === 'over' && (
          <Alert variant='destructive'>
            <AlertTriangle />
            <AlertDescription>
              โดนลาก {formatPoints(inputs.drag)} จุด ขาดทุน{' '}
              {formatUsd(result.lossAtDrag)} ({lossAtDragPct.toFixed(1)}%)
              เกินเพดาน Drawdown {ddPct}% ({formatUsd(ddLimit)}) แล้ว
            </AlertDescription>
          </Alert>
        )}
        {cutOver && (
          <Alert variant='destructive'>
            <AlertTriangle />
            <AlertDescription>
              ตัดขาดทุนไปแล้ว {formatUsd(result.cutLossAtDrag)} เกิน Max loss{' '}
              {maxLossPct}% ({formatUsd(maxLossLimit)})
            </AlertDescription>
          </Alert>
        )}
        {result.skippedOrders > 0 && (
          <Alert>
            <AlertTriangle />
            <AlertDescription>
              โดนลาก {formatPoints(inputs.drag)} จุด ห่างไม้ละ{' '}
              {formatPoints(inputs.gap)} เปิดได้แค่ {result.openedOrders} ไม้
              อีก {result.skippedOrders} ไม้ไม่ถูกเปิดในการจำลองนี้
            </AlertDescription>
          </Alert>
        )}

        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
          <SummaryCard
            label='Lot ทั้งหมด'
            value={formatLots(result.totalLot)}
            note={`${formatUsd(capital)} ÷ ${formatPoints(inputs.divisor)} point`}
          />
          <SummaryCard
            label='Lot ต่อไม้'
            value={formatLots(result.lotPerOrder)}
            note={`${inputs.orders} ไม้ · ใช้จริง ${formatLots(result.lotPerOrder * result.openedOrders)} lot`}
          />
          <SummaryCard
            label={`ขาดทุนลอยที่ ${formatPoints(inputs.drag)} จุด`}
            value={formatUsd(-result.lossAtDrag)}
            note={`ลอย ${lossAtDragPct.toFixed(1)}% ของทุน · Equity ${formatUsd(capital - result.cutLossAtDrag - result.lossAtDrag)}`}
            negative={result.lossAtDrag > 0}
            level={dragLevel}
          />
          <SummaryCard
            label={`ชนเพดาน DD ${ddPct}% เมื่อโดนลาก`}
            value={
              ddDistance === null ? '—' : `${formatPoints(ddDistance)} จุด`
            }
            note={
              ddDistance === null
                ? 'ยังไม่มี lot เปิด'
                : ddDistance <= inputs.drag
                  ? `ขาดทุนถึง ${formatUsd(ddLimit)} ก่อนระยะโดนลาก`
                  : `ขาดทุนถึง ${formatUsd(ddLimit)} · ยังเหลือ ${formatPoints(ddDistance - inputs.drag)} จุด`
            }
            negative={ddDistance !== null && ddDistance <= inputs.drag}
          />
          <SummaryCard
            label={`ตัดขาดทุนแล้ว / Max loss ${maxLossPct}%`}
            value={formatUsd(-result.cutLossAtDrag)}
            note={
              result.cuts.length === 0
                ? `ยังไม่ได้ตัด · ตัดได้ถึง ${formatUsd(maxLossLimit)}`
                : `ตัด ${result.cuts.length} ไม้ · ใช้ไป ${maxLossLimit > 0 ? ((result.cutLossAtDrag / maxLossLimit) * 100).toFixed(0) : '—'}% ของ ${formatUsd(maxLossLimit)}`
            }
            negative={result.cutLossAtDrag > 0}
            level={cutOver ? 'over' : 'ok'}
          />
          <SummaryCard
            label='ทุนหมดเมื่อโดนลาก'
            value={wipeout === null ? '—' : `${formatPoints(wipeout)} จุด`}
            note={
              wipeout === null
                ? 'ยังไม่มี lot เปิด'
                : `ถ้าเปิดครบ ${inputs.orders} ไม้ตามระยะห่าง${result.cuts.length ? ' (ไม่นับไม้ที่ตัด)' : ''}`
            }
            negative={wipeout !== null && wipeout <= inputs.drag}
          />
        </div>

        <Card className='gap-4'>
          <CardHeader>
            <CardTitle className='text-lg'>ขาดทุนลอยตามระยะที่โดนลาก</CardTitle>
          </CardHeader>
          <CardContent>
            <LossChart
              steps={result.steps}
              capital={capital}
              ddLimit={ddLimit}
              ddPct={ddPct}
            />
          </CardContent>
        </Card>

        <Card className='gap-4'>
          <CardHeader>
            <CardTitle className='text-lg'>จำลองทีละขั้น</CardTitle>
            <p className='text-sm text-muted-foreground'>
              กดลูกศรหน้าแถวเพื่อเลือกไม้ แล้วกด &quot;ตัดขาดทุน&quot;
              ขาดทุนของไม้ที่ตัดจะย้ายไปนับใน Max loss
            </p>
          </CardHeader>
          <CardContent>
            <StepTable
              result={result}
              gap={inputs.gap}
              ddLimit={ddLimit}
              maxLossLimit={maxLossLimit}
              onCutsChange={setCuts}
            />
          </CardContent>
        </Card>
        <Card className='gap-4'>
          <CardHeader>
            <CardTitle className='text-lg'>ประเมินวันถึงเป้ากำไร</CardTitle>
          </CardHeader>
          <CardContent className='grid gap-4'>
            <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
              <NumberField
                id='ppd'
                label='กำไรต่อวัน (point)'
                hint={`× Lot ทั้งหมด ${formatLots(result.totalLot)} = ${formatUsd(estimate.perDay)}/วัน`}
                value={pointsPerDay}
                step={100}
                onChange={(v) => set('ppd', v)}
              />
              <NumberField
                id='target'
                label='เป้ากำไร (%)'
                hint={`= ${formatUsd((capital * targetPct) / 100)} ของทุน`}
                value={targetPct}
                step={1}
                onChange={(v) => set('target', v)}
              />
            </div>
            <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
              <SummaryCard
                label='เป้าที่ต้องทำ'
                value={formatUsd(estimate.target)}
                note={
                  result.cutLossAtDrag > 0
                    ? `${targetPct}% ของทุน + คืนขาดทุนที่ตัด ${formatUsd(result.cutLossAtDrag)}`
                    : `${targetPct}% ของทุน`
                }
              />
              <SummaryCard
                label='กำไรต่อวัน'
                value={formatUsd(estimate.perDay)}
                note={`${estimate.perDayPct.toFixed(2)}% ของทุนต่อวัน`}
              />
              <SummaryCard
                label='วันเทรดที่ต้องใช้'
                value={
                  estimate.tradingDays === null
                    ? '—'
                    : `${estimate.tradingDays} วัน`
                }
                note={
                  estimate.tradingDays === null
                    ? 'ไม่ถึงเป้าด้วยกำไรต่อวันนี้'
                    : 'เป้า ÷ กำไรต่อวัน ปัดขึ้น'
                }
              />
              <SummaryCard
                label='คาดว่าถึงเป้า'
                value={
                  estimate.reachDate ? formatThaiDate(estimate.reachDate) : '—'
                }
                note={
                  estimate.calendarDays === null
                    ? 'ไม่ถึงเป้าด้วยกำไรต่อวันนี้'
                    : `${estimate.calendarDays} วันตามปฏิทิน นับเฉพาะจันทร์–ศุกร์ เริ่มวันนี้`
                }
              />
            </div>
          </CardContent>
        </Card>
      </Main>
    </>
  )
}

function SummaryCard({
  label,
  value,
  note,
  negative,
  level = 'ok',
}: {
  label: string
  value: string
  note: string
  negative?: boolean
  level?: DrawdownLevel
}) {
  return (
    <Card className={`gap-1 py-4 ${LEVEL_CARD[level]}`}>
      <CardContent className='grid gap-1 px-4'>
        <div className='text-sm text-muted-foreground'>{label}</div>
        <div
          className={`text-2xl font-bold tabular-nums ${negative ? 'text-red-600 dark:text-red-400' : ''}`}
        >
          {value}
        </div>
        <div className='text-xs text-muted-foreground'>{note}</div>
      </CardContent>
    </Card>
  )
}

const LEVEL_CARD: Record<DrawdownLevel, string> = {
  ok: '',
  near: 'border-amber-500/60 bg-amber-500/10',
  over: 'border-red-500/60 bg-red-500/10',
}

/** Today's date in Thai time, at 00:00 UTC. */
function thaiToday() {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
  })
    .format(new Date())
    .split('-')
    .map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

const thaiDate = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

function formatThaiDate(date: Date) {
  return thaiDate.format(date)
}
