import { useEffect, useMemo, useState } from 'react'
import { getRouteApi } from '@tanstack/react-router'
import {
  type SortingState,
  type VisibilityState,
  flexRender,
  getCoreRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table'
import { cn } from '@/lib/utils'
import { useTableUrlState } from '@/hooks/use-table-url-state'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { DataTablePagination, DataTableToolbar } from '@/components/data-table'
import { type Position, type TradingAccount } from '../data/types'
import {
  sideOptions,
  statusOptions,
  tradesColumns as columns,
} from './trades-columns'
import { TradesSummary } from './trades-summary'

const route = getRouteApi('/_authenticated/trades/')

type TradesTableProps = {
  data: Position[]
  accounts: TradingAccount[]
}

export function TradesTable({ data, accounts }: TradesTableProps) {
  const [sorting, setSorting] = useState<SortingState>([])
  const multiAccount = accounts.length > 1
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({
    open_time: false,
    status: false,
    account: multiAccount,
  })

  const {
    globalFilter,
    onGlobalFilterChange,
    columnFilters,
    onColumnFiltersChange,
    pagination,
    onPaginationChange,
    ensurePageInRange,
  } = useTableUrlState({
    search: route.useSearch(),
    navigate: route.useNavigate(),
    pagination: { defaultPage: 1, defaultPageSize: 20 },
    globalFilter: { enabled: true, key: 'filter' },
    columnFilters: [
      { columnId: 'symbol', searchKey: 'symbol', type: 'array' },
      { columnId: 'side', searchKey: 'side', type: 'array' },
      { columnId: 'status', searchKey: 'status', type: 'array' },
      { columnId: 'account', searchKey: 'account', type: 'array' },
    ],
  })

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      columnVisibility,
      columnFilters,
      globalFilter,
      pagination,
    },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    globalFilterFn: (row, _columnId, filterValue) => {
      const q = String(filterValue).toLowerCase()
      const p = row.original
      return [p.symbol, p.position_id, p.comment]
        .filter((v) => v !== null && v !== undefined)
        .some((v) => String(v).toLowerCase().includes(q))
    },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
    onPaginationChange,
    onGlobalFilterChange,
    onColumnFiltersChange,
  })

  const pageCount = table.getPageCount()
  useEffect(() => {
    ensurePageInRange(pageCount)
  }, [pageCount, ensurePageInRange])

  const symbolOptions = useMemo(
    () =>
      [...new Set(data.map((p) => p.symbol).filter((s): s is string => !!s))]
        .sort()
        .map((s) => ({ label: s, value: s })),
    [data]
  )
  const accountOptions = accounts.map((a) => ({
    label: `${a.login}${a.company ? ` · ${a.company}` : ''}`,
    value: String(a.login),
  }))

  const filteredPositions = table
    .getFilteredRowModel()
    .rows.map((row) => row.original)
  const accountsInView = accounts.filter(
    (a) =>
      !multiAccount ||
      filteredPositions.some((p) => p.account_login === a.login)
  )
  const currencies = new Set(accountsInView.map((a) => a.currency))
  const currency = currencies.size === 1 ? [...currencies][0] : null

  return (
    <div className='flex flex-1 flex-col gap-4'>
      <TradesSummary
        positions={filteredPositions}
        accounts={accountsInView}
        currency={currency}
      />
      <DataTableToolbar
        table={table}
        searchPlaceholder='ค้นหาคู่เงิน, เลขออเดอร์, คอมเมนต์...'
        filters={[
          { columnId: 'symbol', title: 'คู่เงิน', options: symbolOptions },
          { columnId: 'side', title: 'ฝั่ง', options: sideOptions },
          { columnId: 'status', title: 'สถานะ', options: statusOptions },
          ...(multiAccount
            ? [{ columnId: 'account', title: 'บัญชี', options: accountOptions }]
            : []),
        ]}
      />
      <div className='overflow-x-auto rounded-md border'>
        <Table className='min-w-4xl'>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    colSpan={header.colSpan}
                    className={cn(
                      header.column.columnDef.meta?.className,
                      header.column.columnDef.meta?.thClassName
                    )}
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className={cn(
                        cell.column.columnDef.meta?.className,
                        cell.column.columnDef.meta?.tdClassName
                      )}
                    >
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext()
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className='h-24 text-center'
                >
                  ไม่มีเทรดที่ตรงกับตัวกรอง
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <DataTablePagination table={table} className='mt-auto' />
    </div>
  )
}
