import { cn } from '@/lib/utils'
import { Card, CardContent } from '@/components/ui/card'
import {
  formatCurrency,
  formatLots,
  profitClass,
} from '@/features/trades/lib/format'
import { type AdvancedStats } from '../lib/advanced'
import { formatDayShort } from '../lib/range'
import { formatDuration } from '../lib/sessions'
import { InfoLabel } from './info-label'

const num = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
const shortDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Bangkok',
  month: 'short',
  day: '2-digit',
})

type Row = {
  label: string
  info: string
  value: React.ReactNode
  /** Grey text before the value, e.g. a date or a count */
  note?: string | null
  valueClass?: string
}

/** Myfxbook-style table of advanced statistics in three columns. */
export function AdvancedStatsGrid({
  s,
  currency,
}: {
  s: AdvancedStats
  currency: string | null
}) {
  const money = (v: number | null) => formatCurrency(v, currency)
  const pts = (v: number | null) => (v === null ? '—' : num.format(v))
  const ratio = (v: number | null, d = 2) => (v === null ? '—' : v.toFixed(d))
  const pct = (v: number | null) => (v === null ? '—' : `${v.toFixed(2)}%`)
  const won = ({ won, total }: { won: number; total: number }) =>
    total ? `${Math.round((won / total) * 100)}%` : '—'
  const day = (t: string | null | undefined) =>
    t ? shortDate.format(new Date(t)) : null
  const winPct = s.trades ? (s.wins / s.trades) * 100 : 0
  const lossPct = s.trades ? (s.losses / s.trades) * 100 : 0

  const columns: Row[][] = [
    [
      {
        label: 'Trades',
        info: `จำนวนไม้ที่ปิดแล้วในช่วงที่เลือก · ชนะ ${s.wins} · แพ้ ${s.losses}`,
        value: s.trades.toLocaleString(),
      },
      {
        label: 'Profitability',
        info: `สัดส่วนไม้ชนะ (เขียว ${winPct.toFixed(1)}%) และไม้แพ้ (แดง ${lossPct.toFixed(1)}%)`,
        value: (
          <span className='flex h-3 w-32 overflow-hidden rounded-sm bg-muted'>
            <span className='bg-emerald-500' style={{ width: `${winPct}%` }} />
            <span className='bg-red-500' style={{ width: `${lossPct}%` }} />
          </span>
        ),
      },
      {
        label: 'Points',
        info: 'ราคาที่วิ่งได้รวมทุกไม้ เป็น Points ของ MT5 (ราคาที่ขยับ ÷ ทศนิยมเล็กสุดของ symbol) ไม้ sell คิดกลับด้าน',
        value: pts(s.points),
        valueClass: profitClass(s.points),
      },
      {
        label: 'Average Win',
        info: 'ค่าเฉลี่ยของไม้ที่ชนะ เป็น Points และเงิน (หลังหักค่าคอม swap ค่าธรรมเนียม)',
        value: `${pts(s.avgWinPoints)} pts / ${money(s.avgWinMoney)}`,
      },
      {
        label: 'Average Loss',
        info: 'ค่าเฉลี่ยของไม้ที่แพ้ เป็น Points และเงิน',
        value: `${pts(s.avgLossPoints)} pts / ${money(s.avgLossMoney)}`,
      },
      {
        label: 'Lots',
        info: 'ขนาด lot รวมของไม้ที่ปิดแล้ว',
        value: formatLots(s.lots),
      },
      {
        label: 'Commissions',
        info: 'ค่าคอมมิชชันรวมที่โบรกเก็บ',
        value: money(s.commissions),
      },
    ],
    [
      {
        label: 'Longs Won',
        info: 'ไม้ buy ที่ชนะ / ไม้ buy ทั้งหมด',
        note: `(${s.longs.won}/${s.longs.total})`,
        value: won(s.longs),
      },
      {
        label: 'Shorts Won',
        info: 'ไม้ sell ที่ชนะ / ไม้ sell ทั้งหมด',
        note: `(${s.shorts.won}/${s.shorts.total})`,
        value: won(s.shorts),
      },
      {
        label: `Best Trade (${currency ?? 'เงิน'})`,
        info: 'ไม้ที่กำไรสุทธิมากที่สุด (วันที่ปิด)',
        note: day(s.bestMoney?.time),
        value: money(s.bestMoney?.value ?? null),
      },
      {
        label: `Worst Trade (${currency ?? 'เงิน'})`,
        info: 'ไม้ที่ขาดทุนสุทธิมากที่สุด (วันที่ปิด)',
        note: day(s.worstMoney?.time),
        value: money(s.worstMoney?.value ?? null),
      },
      {
        label: 'Best Trade (Points)',
        info: 'ไม้ที่ราคาวิ่งไปทางเราได้มากที่สุด เป็น Points',
        note: day(s.bestPoints?.time),
        value: pts(s.bestPoints?.value ?? null),
      },
      {
        label: 'Worst Trade (Points)',
        info: 'ไม้ที่ราคาวิ่งสวนมากที่สุด เป็น Points',
        note: day(s.worstPoints?.time),
        value: pts(s.worstPoints?.value ?? null),
      },
      {
        label: 'Avg. Daily Drawdown',
        info: `ค่าเฉลี่ยของ drawdown ในแต่ละวันที่มีไม้ปิด (${s.tradingDays} วัน วันตามเวลาไทย) วันหนึ่งเริ่มจาก Balance ต้นวันเป็นยอดสูงสุด แล้วดูว่า Balance ตกจากยอดสูงสุดของวันนั้นลึกสุดเท่าไหร่ วันที่ไม่ตกเลยนับเป็น 0 คิดจากไม้ที่ปิดแล้วเท่านั้น ไม่รวมขาดทุนลอยระหว่างถือไม้`,
        note: pct(s.avgDailyDdPct),
        value: money(s.avgDailyDdMoney),
        valueClass: profitClass(s.avgDailyDdMoney),
      },
      {
        label: 'Avg. Trade Length',
        info: 'เวลาถือไม้เฉลี่ย ตั้งแต่เปิดจนปิด',
        value: formatDuration(s.avgDurationMs),
      },
    ],
    [
      {
        label: 'Profit Factor',
        info: 'กำไรรวมของไม้ที่ชนะ ÷ ขาดทุนรวมของไม้ที่แพ้ มากกว่า 1 คือระบบทำกำไร',
        value: ratio(s.profitFactor),
      },
      {
        label: 'Standard Deviation',
        info: 'ส่วนเบี่ยงเบนมาตรฐานของกำไรสุทธิต่อไม้ ยิ่งสูงผลแต่ละไม้ยิ่งแกว่ง',
        value: money(s.stdDev),
      },
      {
        label: 'Sharpe Ratio',
        info: 'กำไรสุทธิเฉลี่ยต่อไม้ ÷ Standard Deviation (คิดต่อไม้ ไม่ annualize)',
        value: ratio(s.sharpe),
      },
      {
        label: 'Z-Score (Probability)',
        info: 'ทดสอบว่าไม้ชนะ/แพ้มาเป็นชุดหรือสลับกันแบบสุ่ม ค่าลบ = ชนะ/แพ้มักติดกันเป็นชุด ค่าบวก = มักสลับกัน ตัวเลขในวงเล็บคือความมั่นใจ ถ้าต่ำกว่า ~95% ถือว่ายังสุ่มอยู่',
        value:
          s.zScore === null
            ? '—'
            : `${s.zScore.toFixed(2)} (${pct(s.zProbability)})`,
      },
      {
        label: 'Expectancy',
        info: 'ผลที่คาดได้ต่อไม้ = ผลรวม ÷ จำนวนไม้ เป็น Points และเงิน',
        value: `${pts(s.expectancyPoints)} pts / ${money(s.expectancyMoney)}`,
      },
      {
        label: 'AHPR',
        info: 'ผลตอบแทนเฉลี่ยต่อไม้ (ค่าเฉลี่ยเลขคณิต) เทียบกับ Balance ก่อนเปิดไม้นั้น',
        value: pct(s.ahpr),
        valueClass: profitClass(s.ahpr),
      },
      {
        label: 'Max Daily Drawdown',
        info: 'วันที่ Balance ตกจากยอดสูงสุดของวันลึกที่สุด (คิดแบบเดียวกับ Avg. Daily Drawdown)',
        note: s.maxDailyDd
          ? `${formatDayShort(s.maxDailyDd.day)} · ${pct(s.maxDailyDd.pct)}`
          : null,
        value: money(s.maxDailyDd?.money ?? null),
        valueClass: profitClass(s.maxDailyDd?.money ?? null),
      },
      {
        label: 'GHPR',
        info: 'ผลตอบแทนเฉลี่ยต่อไม้แบบทบต้น (ค่าเฉลี่ยเรขาคณิต) สะท้อนการเติบโตจริงของพอร์ต',
        value: pct(s.ghpr),
        valueClass: profitClass(s.ghpr),
      },
    ],
  ]

  return (
    <Card className='py-0'>
      <CardContent className='grid px-0 md:grid-cols-3 md:divide-x'>
        {columns.map((rows, c) => (
          <dl key={c} className={cn(c > 0 && 'border-t md:border-t-0')}>
            {rows.map((r) => (
              <div
                key={r.label}
                className='flex items-center justify-between gap-3 border-b px-4 py-2.5 text-sm last:border-b-0 even:bg-muted/40'
              >
                <dt className='text-muted-foreground'>
                  <InfoLabel label={r.label} info={r.info} />
                </dt>
                <dd
                  className={cn(
                    'flex items-center gap-2 text-end font-medium tabular-nums',
                    r.valueClass
                  )}
                >
                  {r.note && (
                    <span className='font-normal text-muted-foreground'>
                      {r.note}
                    </span>
                  )}
                  {r.value}
                </dd>
              </div>
            ))}
          </dl>
        ))}
      </CardContent>
    </Card>
  )
}
