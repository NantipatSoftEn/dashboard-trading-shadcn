import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight, Scissors, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatLots } from '@/features/trades/lib/format'
import { formatPoints, formatUsd } from '../lib/format'
import {
  drawdownLevel,
  ordersAt,
  type Cut,
  type DrawdownLevel,
  type LotResult,
} from '../lib/lot'

type StepTableProps = {
  result: LotResult
  gap: number
  /** Max drawdown (floating loss) in $ */
  ddLimit: number
  /** Max loss from cut orders in $ */
  maxLossLimit: number
  onCutsChange: (cuts: Cut[]) => void
}

const COLUMNS = 9

/** The drag step by step; each row opens a list of its orders to cut. */
export function StepTable({
  result,
  gap,
  ddLimit,
  maxLossLimit,
  onCutsChange,
}: StepTableProps) {
  const [openRow, setOpenRow] = useState<number | null>(null)

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className='w-8' />
          <TableHead>โดนลาก (จุด)</TableHead>
          <TableHead className='text-right'>ไม้ที่เปิด</TableHead>
          <TableHead className='text-right'>Lot รวม</TableHead>
          <TableHead className='text-right'>ขาดทุนลอย</TableHead>
          <TableHead className='text-right'>ตัดขาดทุนแล้ว</TableHead>
          <TableHead className='text-right'>Equity</TableHead>
          <TableHead className='text-right'>% ลอยของทุน</TableHead>
          <TableHead className='text-right'>เพดาน DD</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {result.steps.map((s) => {
          const level = drawdownLevel(s.loss, ddLimit)
          const open = openRow === s.distance
          const cutsHere = result.cuts.filter((c) => c.distance === s.distance)
          return (
            <Fragment key={s.distance}>
              <TableRow
                className={
                  s.equity <= 0 || level === 'over'
                    ? 'bg-red-500/10 hover:bg-red-500/15'
                    : level === 'near'
                      ? 'bg-amber-500/10 hover:bg-amber-500/15'
                      : undefined
                }
              >
                <TableCell className='py-1'>
                  <Button
                    variant='ghost'
                    size='icon'
                    className='size-7'
                    aria-label={open ? 'ปิดรายการไม้' : 'เลือกไม้ที่จะตัด'}
                    aria-expanded={open}
                    onClick={() => setOpenRow(open ? null : s.distance)}
                  >
                    {open ? <ChevronDown /> : <ChevronRight />}
                  </Button>
                </TableCell>
                <TableCell className='tabular-nums'>
                  {formatPoints(s.distance)}
                  {cutsHere.length > 0 && (
                    <span className='ms-2 text-xs text-red-600 dark:text-red-400'>
                      ตัด {cutsHere.length} ไม้
                    </span>
                  )}
                </TableCell>
                <TableCell className='text-right tabular-nums'>
                  {s.openOrders}
                </TableCell>
                <TableCell className='text-right tabular-nums'>
                  {formatLots(s.openLots)}
                </TableCell>
                <TableCell
                  className={`text-right tabular-nums ${s.loss > 0 ? 'text-red-600 dark:text-red-400' : ''}`}
                >
                  {formatUsd(-s.loss)}
                </TableCell>
                <TableCell
                  className={`text-right tabular-nums ${s.cutLoss > maxLossLimit + 1e-9 ? 'font-semibold text-red-600 dark:text-red-400' : ''}`}
                >
                  {s.cutLoss > 0 ? formatUsd(-s.cutLoss) : '—'}
                </TableCell>
                <TableCell className='text-right tabular-nums'>
                  {formatUsd(s.equity)}
                </TableCell>
                <TableCell className='text-right tabular-nums'>
                  {s.lossPct.toFixed(1)}%
                </TableCell>
                <TableCell className='text-right'>
                  <LevelBadge level={level} />
                </TableCell>
              </TableRow>
              {open && (
                <TableRow className='hover:bg-transparent'>
                  <TableCell colSpan={COLUMNS} className='bg-muted/40'>
                    <CutPanel
                      result={result}
                      gap={gap}
                      distance={s.distance}
                      cutLossBefore={s.cutLoss}
                      maxLossLimit={maxLossLimit}
                      onCutsChange={onCutsChange}
                    />
                  </TableCell>
                </TableRow>
              )}
            </Fragment>
          )
        })}
      </TableBody>
    </Table>
  )
}

function CutPanel({
  result,
  gap,
  distance,
  cutLossBefore,
  maxLossLimit,
  onCutsChange,
}: {
  result: LotResult
  gap: number
  distance: number
  /** Cut loss already taken up to this step */
  cutLossBefore: number
  maxLossLimit: number
  onCutsChange: (cuts: Cut[]) => void
}) {
  const [picked, setPicked] = useState<number[]>([])
  const orders = ordersAt(result, gap, distance)
  const openOrders = orders.filter((o) => o.cutAt === null)
  const pickedOrders = openOrders.filter((o) => picked.includes(o.order))
  const pickedLoss = pickedOrders.reduce((sum, o) => sum + o.loss, 0)
  // Cuts after this step stay; the total cut loss is what the last step shows.
  const totalAfter = result.cutLossAtDrag + pickedLoss
  const over = totalAfter > maxLossLimit + 1e-9

  const cut = () => {
    onCutsChange([
      ...result.cuts,
      ...pickedOrders.map((o) => ({ order: o.order, distance })),
    ])
    setPicked([])
  }
  const undo = (order: number) =>
    onCutsChange(result.cuts.filter((c) => c.order !== order))

  if (orders.length === 0)
    return <p className='text-sm text-muted-foreground'>ยังไม่มีไม้เปิด</p>

  return (
    <div className='grid gap-3'>
      <div className='grid gap-1.5'>
        {orders.map((o) => {
          const id = `cut-${distance}-${o.order}`
          if (o.cutAt !== null)
            return (
              <div
                key={o.order}
                className='flex flex-wrap items-center gap-2 text-sm text-muted-foreground'
              >
                <span className='line-through'>
                  ไม้ {o.order + 1} (เปิดที่ {formatPoints(o.openAt)})
                </span>
                <span className='tabular-nums'>
                  ตัดที่ {formatPoints(o.cutAt)} จุด {formatUsd(-o.loss)}
                </span>
                {o.cutAt === distance && (
                  <Button
                    variant='ghost'
                    size='sm'
                    className='h-7'
                    onClick={() => undo(o.order)}
                  >
                    <Undo2 />
                    ยกเลิกการตัด
                  </Button>
                )}
              </div>
            )
          return (
            <label
              key={o.order}
              htmlFor={id}
              className='flex cursor-pointer items-center gap-2 text-sm'
            >
              <Checkbox
                id={id}
                checked={picked.includes(o.order)}
                onCheckedChange={(v) =>
                  setPicked((p) =>
                    v ? [...p, o.order] : p.filter((x) => x !== o.order)
                  )
                }
              />
              <span>
                ไม้ {o.order + 1} (เปิดที่ {formatPoints(o.openAt)})
              </span>
              <span
                className={`tabular-nums ${o.loss > 0 ? 'text-red-600 dark:text-red-400' : ''}`}
              >
                {formatUsd(-o.loss)}
              </span>
            </label>
          )
        })}
      </div>
      {openOrders.length > 0 && (
        <div className='flex flex-wrap items-center gap-3'>
          <Button
            variant='destructive'
            size='sm'
            disabled={pickedOrders.length === 0}
            onClick={cut}
          >
            <Scissors />
            ตัดขาดทุน
            {pickedOrders.length > 0 && ` ${pickedOrders.length} ไม้`}
          </Button>
          <span
            className={`text-xs tabular-nums ${over ? 'font-semibold text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}
          >
            {pickedOrders.length > 0
              ? `ตัดเพิ่ม ${formatUsd(-pickedLoss)} · รวมตัดแล้ว ${formatUsd(-totalAfter)} จาก Max loss ${formatUsd(maxLossLimit)}`
              : `ตัดแล้วถึงขั้นนี้ ${formatUsd(-cutLossBefore)} · Max loss ${formatUsd(maxLossLimit)}`}
            {over && ' · เกิน Max loss'}
          </span>
        </div>
      )}
    </div>
  )
}

function LevelBadge({ level }: { level: DrawdownLevel }) {
  if (level === 'over')
    return (
      <span className='text-xs font-semibold text-red-600 dark:text-red-400'>
        เกินแล้ว
      </span>
    )
  if (level === 'near')
    return (
      <span className='text-xs font-semibold text-amber-600 dark:text-amber-400'>
        ใกล้เพดาน
      </span>
    )
  return <span className='text-xs text-muted-foreground'>ปลอดภัย</span>
}
