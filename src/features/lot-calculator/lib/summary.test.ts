import { describe, expect, it } from 'vitest'
import { buildLotSummary } from './summary'

const base = {
  capital: 10000,
  divisor: 12500,
  orders: 5,
  drag: 12500,
  gap: 2500,
  ddPct: 30,
  maxLossPct: 10,
  pointsPerDay: 500,
  targetPct: 10,
  balance: 10000,
  capitalTyped: false,
  now: new Date('2026-12-10T21:03:00Z'),
}

describe('lot summary for AI', () => {
  it('lists inputs, results and every step with a DD status', () => {
    const text = buildLotSummary(base)
    expect(text).toContain('ข้อมูล ณ 2026-12-11 04:03 (เวลาไทย)')
    expect(text).toContain(
      '- ทุน: $10,000.00 (ดึงจาก Balance ของบัญชีที่เลือก)'
    )
    expect(text).toContain('- Drawdown สูงสุด: 30% ของทุน = $3,000.00')
    expect(text).toContain('- Lot ต่อไม้: 0.16')
    expect(text).toContain('สถานะ DD: เกินเพดาน')
    // 6 step rows (0 … 12,500), header and separator
    const rows = text.split('\n').filter((l) => l.startsWith('|'))
    expect(rows).toHaveLength(8)
    expect(rows[2]).toBe(
      '| 0 | 1 | 0.16 | $0.00 | $0.00 | $10,000.00 | 0.0% | ปกติ |'
    )
    expect(rows[7]).toBe(
      '| 12,500 | 5 | 0.80 | -$6,000.00 | $0.00 | $4,000.00 | 60.0% | เกินเพดาน |'
    )
  })

  it('includes cuts, max loss and the days to target', () => {
    const text = buildLotSummary({
      ...base,
      cuts: [{ order: 0, distance: 5000 }],
    })
    expect(text).toContain('- ไม้ที่ตัดขาดทุน: ไม้ 1 ตัดที่ 5,000 point')
    expect(text).toContain(
      '- ขาดทุนที่ตัดแล้ว: -$800.00 จาก Max loss $1,000.00'
    )
    expect(text).toContain('- เป้าที่ต้องทำ: $1,800.00')
    // Friday 2026-12-11 in Thai time; 1800 / 400 = 5 trading days
    expect(text).toContain('5 วัน (7 วันตามปฏิทิน) คาดว่าถึงเป้า 2026-12-17')
  })

  it('says when the capital was typed in and has no instruction to the AI', () => {
    const text = buildLotSummary({ ...base, capitalTyped: true, balance: null })
    expect(text).toContain('(กรอกเอง)')
    expect(text).toContain('- Balance บัญชีที่เลือก: ไม่มี')
    expect(text).not.toMatch(/ช่วย|กรุณา/)
  })
})
