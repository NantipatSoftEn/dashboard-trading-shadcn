import { type ColumnDef } from '@tanstack/react-table'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { DataTableColumnHeader } from '@/components/data-table'
import { type Position } from '../data/types'
import {
  formatDateTime,
  formatLots,
  formatMoney,
  formatPlannedRR,
  formatPrice,
  formatR,
  profitClass,
} from '../lib/format'
import { matchesPipFilter, parsePipFilter, tradePoints } from '../lib/pips'

export const sideOptions = [
  { label: 'Buy', value: 'buy' },
  { label: 'Sell', value: 'sell' },
]

export const statusOptions = [
  { label: 'ปิดแล้ว', value: 'closed' },
  { label: 'ปิดบางส่วน', value: 'partial' },
  { label: 'ยังเปิดอยู่', value: 'open' },
]

const inList = (value: unknown, list: string[]) => list.includes(String(value))

const num = 'text-end tabular-nums'

export const tradesColumns: ColumnDef<Position>[] = [
  {
    accessorKey: 'close_time',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='ปิดเมื่อ' />
    ),
    cell: ({ row }) =>
      row.original.close_time ? (
        <span className='whitespace-nowrap'>
          {formatDateTime(row.original.close_time)}
        </span>
      ) : (
        <Badge variant='outline'>ยังเปิดอยู่</Badge>
      ),
    sortingFn: 'datetime',
    sortUndefined: 'first',
    enableHiding: false,
  },
  {
    accessorKey: 'open_time',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='เปิดเมื่อ' />
    ),
    cell: ({ row }) => (
      <span className='whitespace-nowrap text-muted-foreground'>
        {formatDateTime(row.original.open_time)}
      </span>
    ),
    sortingFn: 'datetime',
  },
  {
    accessorKey: 'symbol',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='คู่เงิน' />
    ),
    cell: ({ row }) => (
      <span className='font-medium'>{row.original.symbol ?? '—'}</span>
    ),
    filterFn: (row, id, value: string[]) => inList(row.getValue(id), value),
    enableHiding: false,
  },
  {
    accessorKey: 'side',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='ฝั่ง' />
    ),
    cell: ({ row }) => (
      <Badge variant={row.original.side === 'buy' ? 'default' : 'secondary'}>
        {row.original.side === 'buy' ? 'Buy' : 'Sell'}
      </Badge>
    ),
    filterFn: (row, id, value: string[]) => inList(row.getValue(id), value),
  },
  {
    accessorKey: 'volume',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Lot' className={num} />
    ),
    cell: ({ row }) => formatLots(row.original.volume),
    meta: { className: num },
  },
  {
    accessorKey: 'open_price',
    header: 'ราคาเปิด',
    cell: ({ row }) =>
      formatPrice(row.original.open_price, row.original.digits),
    enableSorting: false,
    meta: { className: num },
  },
  {
    accessorKey: 'close_price',
    header: 'ราคาปิด',
    cell: ({ row }) =>
      formatPrice(row.original.close_price, row.original.digits),
    enableSorting: false,
    meta: { className: num },
  },
  {
    accessorKey: 'sl',
    header: 'SL',
    cell: ({ row }) => formatPrice(row.original.sl, row.original.digits),
    enableSorting: false,
    meta: { className: cn(num, 'text-muted-foreground') },
  },
  {
    accessorKey: 'tp',
    header: 'TP',
    cell: ({ row }) => formatPrice(row.original.tp, row.original.digits),
    enableSorting: false,
    meta: { className: cn(num, 'text-muted-foreground') },
  },
  {
    accessorKey: 'net_profit',
    header: ({ column }) => (
      <DataTableColumnHeader
        column={column}
        title='กำไร/ขาดทุน'
        className={num}
      />
    ),
    cell: ({ row }) => (
      <span
        className={cn('font-medium', profitClass(row.original.net_profit))}
        title={`profit ${row.original.profit} · commission ${row.original.commission} · swap ${row.original.swap}`}
      >
        {formatMoney(row.original.net_profit)}
      </span>
    ),
    meta: { className: num },
    enableHiding: false,
  },
  {
    id: 'pips',
    accessorFn: (p) => tradePoints(p) ?? undefined,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Pips' className={num} />
    ),
    cell: ({ row }) => {
      const pts = tradePoints(row.original)
      return (
        <span
          className={profitClass(pts)}
          title='ระยะราคาจากราคาเปิดถึงราคาปิด เป็นจุดของ MT5 (ทอง $1 = 100 pip)'
        >
          {pts === null
            ? '—'
            : `${pts > 0 ? '+' : ''}${pts.toLocaleString('en-US', { maximumFractionDigits: 1 })}`}
        </span>
      )
    },
    filterFn: (row, _id, value: string) => {
      const f = parsePipFilter(value)
      return f === null || matchesPipFilter(row.original, f)
    },
    sortUndefined: 'last',
    meta: { className: num },
  },
  {
    accessorKey: 'r_multiple',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='R ที่ได้' className={num} />
    ),
    cell: ({ row }) => (
      <span className={profitClass(row.original.r_multiple)}>
        {formatR(row.original.r_multiple)}
      </span>
    ),
    sortUndefined: 'last',
    meta: { className: num },
  },
  {
    accessorKey: 'planned_rr',
    header: ({ column }) => (
      <DataTableColumnHeader
        column={column}
        title='RR ที่ตั้ง'
        className={num}
      />
    ),
    cell: ({ row }) => formatPlannedRR(row.original.planned_rr),
    sortUndefined: 'last',
    meta: { className: cn(num, 'text-muted-foreground') },
  },
  {
    accessorKey: 'status',
    header: 'สถานะ',
    cell: ({ row }) =>
      statusOptions.find((s) => s.value === row.original.status)?.label,
    filterFn: (row, id, value: string[]) => inList(row.getValue(id), value),
    enableSorting: false,
  },
]
