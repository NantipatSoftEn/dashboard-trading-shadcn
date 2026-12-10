import { describe, expect, it } from 'vitest'
import { calculateLots, floorLot, lossAt } from './lot'

describe('lot calculator', () => {
  it('divides capital by points and splits the lot evenly', () => {
    const r = calculateLots({
      capital: 10000,
      divisor: 12500,
      orders: 5,
      drag: 12500,
      gap: 2500,
    })
    expect(r.totalLot).toBeCloseTo(0.8)
    expect(r.lotPerOrder).toBeCloseTo(0.16)
    expect(r.openedOrders).toBe(5)
    expect(r.skippedOrders).toBe(0)
    // 12500 + 10000 + 7500 + 5000 + 2500 = 37500 points × 0.16
    expect(r.lossAtDrag).toBeCloseTo(6000)
    expect(r.steps.map((s) => s.distance)).toEqual([
      0, 2500, 5000, 7500, 10000, 12500,
    ])
    expect(r.steps.map((s) => s.openOrders)).toEqual([1, 2, 3, 4, 5, 5])
    expect(r.steps[5].equity).toBeCloseTo(4000)
    expect(r.steps[5].lossPct).toBeCloseTo(60)
  })

  it('rounds lots down to 0.01', () => {
    expect(floorLot(0.08)).toBeCloseTo(0.08)
    expect(floorLot(0.016)).toBeCloseTo(0.01)
    expect(floorLot(0.3 / 1)).toBeCloseTo(0.3)
    expect(floorLot(0.009)).toBe(0)
    const r = calculateLots({
      capital: 1000,
      divisor: 12500,
      orders: 5,
      drag: 12500,
      gap: 2500,
    })
    expect(r.totalLot).toBeCloseTo(0.08)
    expect(r.lotPerOrder).toBeCloseTo(0.01)
  })

  it('skips orders the drag never reaches', () => {
    const r = calculateLots({
      capital: 10000,
      divisor: 12500,
      orders: 8,
      drag: 12500,
      gap: 2500,
    })
    expect(r.openedOrders).toBe(5)
    expect(r.skippedOrders).toBe(3)
    expect(r.lotPerOrder).toBeCloseTo(0.1)
    expect(r.lossAtDrag).toBeCloseTo(3750)
  })

  it('adds the drag as a last step when it is not a multiple of the gap', () => {
    const r = calculateLots({
      capital: 10000,
      divisor: 10000,
      orders: 2,
      drag: 6000,
      gap: 2500,
    })
    expect(r.steps.map((s) => s.distance)).toEqual([0, 2500, 5000, 6000])
    expect(r.steps[r.steps.length - 1].openOrders).toBe(2)
    // 0.5 lot × (6000 + 3500)
    expect(r.lossAtDrag).toBeCloseTo(4750)
  })

  it('finds where the loss eats the whole capital', () => {
    const r = calculateLots({
      capital: 10000,
      divisor: 12500,
      orders: 5,
      drag: 12500,
      gap: 2500,
    })
    // At 12500 the loss is 6000 with 5 × 0.16 = 0.8 lot open: 4000 / 0.8 = 5000 more
    expect(r.wipeoutDistance).toBeCloseTo(17500)
    expect(lossAt(17500, 0.16, 5, 2500)).toBeCloseTo(10000)
  })

  it('has no wipeout when the lot rounds to zero', () => {
    const r = calculateLots({
      capital: 50,
      divisor: 12500,
      orders: 5,
      drag: 12500,
      gap: 2500,
    })
    expect(r.totalLot).toBe(0)
    expect(r.wipeoutDistance).toBeNull()
    expect(r.lossAtDrag).toBe(0)
  })
})
