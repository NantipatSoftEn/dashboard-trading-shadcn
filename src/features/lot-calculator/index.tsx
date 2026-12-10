import { getRouteApi } from '@tanstack/react-router'
import { AlertTriangle, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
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
import { formatPoints, formatUsd } from './lib/format'
import {
  calculateLots,
  DEFAULTS,
  distanceForLoss,
  drawdownLevel,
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
  const result = calculateLots(inputs)
  const ddPct = search.dd ?? DEFAULTS.maxDrawdownPct
  const ddLimit = (capital * ddPct) / 100
  const ddDistance = distanceForLoss(
    ddLimit,
    result.lotPerOrder,
    inputs.orders,
    inputs.gap
  )
  const dragLevel = drawdownLevel(result.lossAtDrag, ddLimit)

  const set = (key: keyof typeof inputs | 'dd', value: number) =>
    navigate({
      search: (prev) => ({ ...prev, [key]: value }),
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
      ddPct,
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
          <CardContent className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6'>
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

        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5'>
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
            label={`ขาดทุนที่ ${formatPoints(inputs.drag)} จุด`}
            value={formatUsd(-result.lossAtDrag)}
            note={`${lossAtDragPct.toFixed(1)}% ของทุน · เหลือ ${formatUsd(capital - result.lossAtDrag)}`}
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
            label='ทุนหมดเมื่อโดนลาก'
            value={wipeout === null ? '—' : `${formatPoints(wipeout)} จุด`}
            note={
              wipeout === null
                ? 'ยังไม่มี lot เปิด'
                : `ถ้าเปิดครบ ${inputs.orders} ไม้ตามระยะห่าง`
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
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>โดนลาก (จุด)</TableHead>
                  <TableHead className='text-right'>ไม้ที่เปิด</TableHead>
                  <TableHead className='text-right'>Lot รวม</TableHead>
                  <TableHead className='text-right'>ขาดทุนลอย</TableHead>
                  <TableHead className='text-right'>Equity</TableHead>
                  <TableHead className='text-right'>% ของทุน</TableHead>
                  <TableHead className='text-right'>เพดาน DD</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.steps.map((s) => {
                  const level = drawdownLevel(s.loss, ddLimit)
                  return (
                    <TableRow
                      key={s.distance}
                      className={
                        s.equity <= 0 || level === 'over'
                          ? 'bg-red-500/10 hover:bg-red-500/15'
                          : level === 'near'
                            ? 'bg-amber-500/10 hover:bg-amber-500/15'
                            : undefined
                      }
                    >
                      <TableCell className='tabular-nums'>
                        {formatPoints(s.distance)}
                      </TableCell>
                      <TableCell className='text-right tabular-nums'>
                        {s.openOrders}
                      </TableCell>
                      <TableCell className='text-right tabular-nums'>
                        {formatLots(s.openLots)}
                      </TableCell>
                      <TableCell
                        className={`text-right tabular-nums ${s.loss > 0 ? 'text-red-600 dark:text-red-400' : ''}`}
                      >
                        {formatUsd(-s.loss)}
                      </TableCell>
                      <TableCell className='text-right tabular-nums'>
                        {formatUsd(s.equity)}
                      </TableCell>
                      <TableCell className='text-right tabular-nums'>
                        {s.lossPct.toFixed(1)}%
                      </TableCell>
                      <TableCell className='text-right'>
                        <LevelBadge level={level} />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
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

function LevelBadge({ level }: { level: DrawdownLevel }) {
  if (level === 'over')
    return (
      <span className='text-xs font-semibold text-red-600 dark:text-red-400'>
        เกินแล้ว
      </span>
    )
  if (level === 'near')
    return (
      <span className='text-xs font-semibold text-amber-600 dark:text-amber-400'>
        ใกล้เพดาน
      </span>
    )
  return <span className='text-xs text-muted-foreground'>ปลอดภัย</span>
}
