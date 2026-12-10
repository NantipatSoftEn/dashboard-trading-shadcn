const usd = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const points = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** $1,234.56 / -$12.30 */
export function formatUsd(value: number) {
  const sign = Math.round(value * 100) < 0 ? '-' : ''
  return `${sign}$${usd.format(Math.abs(value))}`
}

/** 12,500 */
export function formatPoints(value: number) {
  return points.format(value)
}
