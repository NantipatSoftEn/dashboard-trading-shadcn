const dateTime = new Intl.DateTimeFormat('th-TH-u-ca-gregory', {
  timeZone: 'Asia/Bangkok',
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

const money = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
})

const fallbackPrice = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 5,
  useGrouping: false,
})
const priceByDigits = new Map<number, Intl.NumberFormat>()

const lots = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** Thai time (Asia/Bangkok), Gregorian year: 07/12/26 18:59 */
export function formatDateTime(iso: string | null | undefined) {
  return iso ? dateTime.format(new Date(iso)) : '—'
}

/** +1,234.56 / -12.30 / 0.00 */
export function formatMoney(value: number) {
  return money.format(value)
}

/** Price with the symbol's MT5 digits (e.g. EURUSD 1.08345, XAUUSD 2650.25) */
export function formatPrice(value: number | null, digits?: number | null) {
  if (value === null) return '—'
  if (digits === null || digits === undefined)
    return fallbackPrice.format(value)
  let fmt = priceByDigits.get(digits)
  if (!fmt) {
    fmt = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      useGrouping: false,
    })
    priceByDigits.set(digits, fmt)
  }
  return fmt.format(value)
}

export function formatLots(value: number) {
  return lots.format(value)
}

/** +1.25R */
export function formatR(value: number | null) {
  if (value === null) return '—'
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(2)}R`
}

/** 1:2.0 */
export function formatPlannedRR(value: number | null) {
  return value === null ? '—' : `1:${value.toFixed(1)}`
}

export function profitClass(value: number | null) {
  if (value === null || value === 0) return 'text-muted-foreground'
  return value > 0
    ? 'text-emerald-600 dark:text-emerald-400'
    : 'text-red-600 dark:text-red-400'
}

const currencySymbols: Record<string, string> = { THB: '฿', USD: '$', EUR: '€' }
const amount = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** ฿200,022.48 / -฿66.84 (code suffix when the symbol is unknown) */
export function formatCurrency(value: number | null, currency?: string | null) {
  if (value === null) return '—'
  const abs = amount.format(Math.abs(value))
  const sign = Math.round(value * 100) < 0 ? '-' : ''
  const symbol = currency ? currencySymbols[currency] : undefined
  if (symbol) return `${sign}${symbol}${abs}`
  return currency ? `${sign}${abs} ${currency}` : `${sign}${abs}`
}
