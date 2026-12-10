import { describe, expect, it } from 'vitest'
import { calculateLots, estimateTarget, ordersAt } from './lot'

const base = {
  capital: 10000,
  divisor: 12500,
  orders: 5,
  drag: 12500,
  gap: 2500,
}

describe('cutting orders', () => {
  it('moves a cut order from floating to cut loss', () => {
    const r = calculateLots({ ...base, cuts: [{ order: 0, distance: 5000 }] })
    // order 1 cut at 5000: 5000 × 0.16
    const at5000 = r.steps[2]
    expect(at5000.cutLoss).toBeCloseTo(800)
    expect(at5000.openOrders).toBe(2)
    expect(at5000.loss).toBeCloseTo(400)
    expect(r.steps[1].cutLoss).toBe(0)
    const last = r.steps[5]
    expect(last.openOrders).toBe(4)
    expect(last.loss).toBeCloseTo(4000)
    expect(last.cutLoss).toBeCloseTo(800)
    expect(last.equity).toBeCloseTo(5200)
    expect(r.cutLossAtDrag).toBeCloseTo(800)
  })

  it('finds the DD point on floating loss and wipeout on all loss', () => {
    const r = calculateLots(
      { ...base, cuts: [{ order: 0, distance: 5000 }] },
      3000
    )
    expect(r.ddDistance).toBeCloseTo(10000 + 600 / 0.64)
    expect(r.wipeoutDistance).toBeCloseTo(12500 + 5200 / 0.64)
  })

  it('keeps the old results with no cuts', () => {
    const r = calculateLots(base, 3000)
    expect(r.ddDistance).toBeCloseTo(7500 + 600 / 0.64)
    expect(r.wipeoutDistance).toBeCloseTo(17500)
  })

  it('drops cuts the inputs make impossible', () => {
    const r = calculateLots({
      ...base,
      cuts: [
        { order: 2, distance: 2500 }, // not open yet
        { order: 9, distance: 5000 }, // no such order
        { order: 1, distance: 3000 }, // not a step
        { order: 1, distance: 5000 },
        { order: 1, distance: 7500 }, // already cut
      ],
    })
    expect(r.cuts).toEqual([{ order: 1, distance: 5000 }])
  })

  it('lists the orders at a step with their losses', () => {
    const r = calculateLots({ ...base, cuts: [{ order: 0, distance: 5000 }] })
    const list = ordersAt(r, base.gap, 7500)
    expect(list.map((o) => o.order)).toEqual([0, 1, 2, 3])
    expect(list[0].cutAt).toBe(5000)
    expect(list[0].loss).toBeCloseTo(800)
    expect(list[1].cutAt).toBeNull()
    expect(list[1].loss).toBeCloseTo(800)
  })
})

describe('days to target', () => {
  it('adds the cut loss to the target and counts Mon–Fri', () => {
    const e = estimateTarget({
      capital: 10000,
      totalLot: 0.8,
      pointsPerDay: 500,
      targetPct: 10,
      cutLoss: 800,
      start: new Date(Date.UTC(2026, 11, 11)), // Friday
    })
    expect(e.perDay).toBeCloseTo(400)
    expect(e.perDayPct).toBeCloseTo(4)
    expect(e.target).toBeCloseTo(1800)
    expect(e.tradingDays).toBe(5)
    expect(e.reachDate?.toISOString().slice(0, 10)).toBe('2026-12-17')
    expect(e.calendarDays).toBe(7)
  })

  it('never reaches the target without profit', () => {
    const e = estimateTarget({
      capital: 10000,
      totalLot: 0,
      pointsPerDay: 500,
      targetPct: 10,
      cutLoss: 0,
      start: new Date(Date.UTC(2026, 11, 11)),
    })
    expect(e.tradingDays).toBeNull()
  })
})
