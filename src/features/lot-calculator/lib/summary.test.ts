import { describe, expect, it } from 'vitest'
import { buildLotSummary } from './summary'

const base = {
  capital: 10000,
  divisor: 12500,
  orders: 5,
  drag: 12500,
  gap: 2500,
  ddPct: 30,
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
    expect(rows[2]).toBe('| 0 | 1 | 0.16 | $0.00 | $10,000.00 | 0.0% | ปกติ |')
    expect(rows[7]).toBe(
      '| 12,500 | 5 | 0.80 | -$6,000.00 | $4,000.00 | 60.0% | เกินเพดาน |'
    )
  })

  it('says when the capital was typed in and has no instruction to the AI', () => {
    const text = buildLotSummary({ ...base, capitalTyped: true, balance: null })
    expect(text).toContain('(กรอกเอง)')
    expect(text).toContain('- Balance บัญชีที่เลือก: ไม่มี')
    expect(text).not.toMatch(/ช่วย|กรุณา/)
  })
})
