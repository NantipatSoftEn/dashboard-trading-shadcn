import { formatLots } from '@/features/trades/lib/format'
import { formatPoints, formatUsd } from './format'
import {
  calculateLots,
  distanceForLoss,
  DRAWDOWN_WARN_RATIO,
  drawdownLevel,
  LOT_STEP,
  USD_PER_POINT_PER_LOT,
  type DrawdownLevel,
  type LotInputs,
} from './lot'

export type SummaryInput = LotInputs & {
  /** Max drawdown in % of capital */
  ddPct: number
  /** Balance of the selected account, or null when there is none */
  balance: number | null
  /** True when the capital was typed in, false when it came from the balance */
  capitalTyped: boolean
  /** When the summary was made */
  now: Date
}

const LEVEL_TEXT: Record<DrawdownLevel, string> = {
  ok: 'ปกติ',
  near: 'ใกล้เพดาน',
  over: 'เกินเพดาน',
}

const thaiTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Bangkok',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

/** 2026-12-11 04:03 in Thai time */
function formatThaiTime(date: Date) {
  const p = Object.fromEntries(
    thaiTime.formatToParts(date).map((x) => [x.type, x.value])
  )
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`
}

function pct(value: number) {
  return `${value.toFixed(1)}%`
}

/**
 * Everything the lot calculator shows, as Markdown (Thai, English terms) for
 * pasting into another AI. Data only: no question or instruction to the AI.
 */
export function buildLotSummary(input: SummaryInput): string {
  const { capital, divisor, orders, drag, gap, ddPct, balance } = input
  const r = calculateLots(input)
  const ddLimit = (capital * ddPct) / 100
  const ddDistance = distanceForLoss(ddLimit, r.lotPerOrder, orders, gap)
  const dragLevel = drawdownLevel(r.lossAtDrag, ddLimit)
  const lossAtDragPct = capital > 0 ? (r.lossAtDrag / capital) * 100 : 0

  const capitalSource = input.capitalTyped
    ? 'กรอกเอง'
    : balance !== null
      ? 'ดึงจาก Balance ของบัญชีที่เลือก'
      : 'ค่าตัวอย่าง (ยังไม่มีบัญชี)'

  const lines: string[] = [
    '# คำนวณ Lot ทองคำ (XAUUSD)',
    '',
    `ข้อมูล ณ ${formatThaiTime(input.now)} (เวลาไทย)`,
    '',
    '## ค่าที่ตั้ง',
    `- ทุน: ${formatUsd(capital)} (${capitalSource})`,
    `- Balance บัญชีที่เลือก: ${balance === null ? 'ไม่มี' : formatUsd(balance)}`,
    `- จำนวน point ที่หาร: ${formatPoints(divisor)}`,
    `- จำนวนไม้: ${orders}`,
    `- ระยะโดนลาก: ${formatPoints(drag)} point (ราคาวิ่งสวนไม้แรก)`,
    `- ระยะห่างแต่ละไม้: ${formatPoints(gap)} point`,
    `- Drawdown สูงสุด: ${ddPct}% ของทุน = ${formatUsd(ddLimit)}`,
    '',
    '## สูตรและสมมติฐาน',
    `- ทองคำ 1 lot ขยับ 1 point = $${USD_PER_POINT_PER_LOT} (point = MT5 point, ราคาทองขยับ $1 = 100 point)`,
    `- Lot ทั้งหมด = ทุน ÷ จำนวน point ที่หาร แล้วปัดลงเป็นขั้น ${LOT_STEP} lot`,
    `- Lot ต่อไม้ = Lot ทั้งหมด ÷ จำนวนไม้ แล้วปัดลงเป็นขั้น ${LOT_STEP} lot (ทุกไม้ lot เท่ากัน)`,
    '- ไม้แรกเปิดที่ระยะ 0 จากนั้นราคาวิ่งสวนทางเดียว เปิดไม้ถัดไปทุก "ระยะห่าง" point ไปทางเดียวกัน จนครบจำนวนไม้',
    '- ไม้ที่จะเปิดตรงหรือเลยระยะโดนลากพอดี ไม่ถูกนับว่าเปิด',
    '- ขาดทุนลอย = ผลรวมของ (ระยะที่ราคาอยู่ − ระยะที่ไม้นั้นเปิด) × Lot ต่อไม้ ของทุกไม้ที่เปิดแล้ว',
    '- ไม่รวม spread, commission, swap และไม่มีการปิดไม้ระหว่างทาง',
    `- สถานะ DD: "เกินเพดาน" เมื่อขาดทุนเกิน Drawdown สูงสุด, "ใกล้เพดาน" เมื่อถึง ${Math.round(DRAWDOWN_WARN_RATIO * 100)}% ของเพดานขึ้นไป`,
    '- จุดชนเพดาน DD และจุดทุนหมด คิดแบบราคาวิ่งสวนต่อเกินระยะโดนลากได้ และเปิดไม้ครบตามระยะห่าง',
    '',
    '## ผลลัพธ์',
    `- Lot ทั้งหมด: ${formatLots(r.totalLot)}`,
    `- Lot ต่อไม้: ${formatLots(r.lotPerOrder)}`,
    `- ไม้ที่เปิดภายในระยะโดนลาก: ${r.openedOrders} จาก ${orders} ไม้ (ไม่ได้เปิด ${r.skippedOrders} ไม้) ใช้ lot จริง ${formatLots(r.lotPerOrder * r.openedOrders)}`,
    `- ขาดทุนลอยที่ระยะ ${formatPoints(drag)} point: ${formatUsd(-r.lossAtDrag)} (${pct(lossAtDragPct)} ของทุน) เหลือ Equity ${formatUsd(capital - r.lossAtDrag)} · สถานะ DD: ${LEVEL_TEXT[dragLevel]}`,
    `- ชนเพดาน DD ${ddPct}% (${formatUsd(ddLimit)}) เมื่อโดนลาก: ${ddDistance === null ? 'ไม่มี (ยังไม่มี lot เปิด)' : `${formatPoints(ddDistance)} point`}`,
    `- ทุนหมดเมื่อโดนลาก: ${r.wipeoutDistance === null ? 'ไม่มี (ยังไม่มี lot เปิด)' : `${formatPoints(r.wipeoutDistance)} point`}`,
  ]

  if (r.lotPerOrder === 0) {
    lines.push(
      `- คำเตือน: Lot ต่อไม้ต่ำกว่า ${LOT_STEP} ซึ่ง MT5 ส่งคำสั่งไม่ได้`
    )
  }

  lines.push(
    '',
    '## จำลองทีละขั้น',
    '| โดนลาก (point) | ไม้ที่เปิด | Lot รวม | ขาดทุนลอย | Equity | % ของทุน | สถานะ DD |',
    '|---:|---:|---:|---:|---:|---:|---|'
  )
  for (const s of r.steps) {
    lines.push(
      `| ${formatPoints(s.distance)} | ${s.openOrders} | ${formatLots(s.openLots)} | ${formatUsd(-s.loss)} | ${formatUsd(s.equity)} | ${pct(s.lossPct)} | ${LEVEL_TEXT[drawdownLevel(s.loss, ddLimit)]} |`
    )
  }

  return lines.join('\n') + '\n'
}
