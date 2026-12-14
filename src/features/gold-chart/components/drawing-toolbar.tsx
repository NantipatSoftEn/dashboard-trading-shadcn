import { useState } from 'react'
import {
  Magnet,
  Minus,
  MousePointer2,
  MoveUpRight,
  Rows4,
  Trash2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTheme } from '@/context/theme-provider'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/confirm-dialog'
import {
  DRAWING_COLOR_LABEL,
  DRAWING_COLORS,
  type DrawingColor,
  drawingColorHex,
  type DrawingTool,
} from '../lib/drawings'
import { type DrawingTools } from './use-drawing-tools'

const TOOLS: {
  tool: DrawingTool
  label: string
  icon: React.ComponentType<{ className?: string }>
}[] = [
  { tool: 'cursor', label: 'ลูกศร: เลือก/ลากเส้น', icon: MousePointer2 },
  { tool: 'hline', label: 'เส้นแนวนอน (คลิก 1 จุด)', icon: Minus },
  { tool: 'trend', label: 'เส้นเอียง (คลิก 2 จุด)', icon: MoveUpRight },
  {
    tool: 'fib',
    label: 'Fib Retracement (คลิกจุดเริ่ม แล้วจุดจบ)',
    icon: Rows4,
  },
]

/** Tools above the chart; on the right, settings of the selected line. */
export function DrawingToolbar({ tools }: { tools: DrawingTools }) {
  const [confirm, setConfirm] = useState(false)
  return (
    <div className='flex flex-wrap items-center gap-1'>
      {TOOLS.map(({ tool, label, icon: Icon }) => (
        <Button
          key={tool}
          type='button'
          size='sm'
          variant={tools.tool === tool ? 'default' : 'outline'}
          className='h-8 gap-1 px-2'
          aria-pressed={tools.tool === tool}
          title={label}
          onClick={() => tools.setTool(tool)}
        >
          <Icon className='size-4' />
          {tool === 'fib' && <span className='text-xs'>Fib</span>}
        </Button>
      ))}
      <Button
        type='button'
        size='sm'
        variant={tools.magnet ? 'default' : 'outline'}
        className='h-8 px-2'
        aria-pressed={tools.magnet}
        title='แม่เหล็ก: จุดดูดไปติด Open/High/Low/Close ของแท่งที่ใกล้'
        onClick={() => tools.setMagnet(!tools.magnet)}
      >
        <Magnet className='size-4' />
      </Button>
      <Button
        type='button'
        size='sm'
        variant='outline'
        className='h-8 px-2'
        title='ลบเส้นทั้งหมด'
        disabled={!tools.count}
        onClick={() => setConfirm(true)}
      >
        <Trash2 className='size-4' />
        <span className='text-xs'>ลบทั้งหมด</span>
      </Button>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title='ลบเส้นทั้งหมด?'
        desc={`เส้นที่วาดไว้ทั้ง ${tools.count} เส้นของสัญลักษณ์นี้จะหายจากทุก TF`}
        confirmText='ลบทั้งหมด'
        cancelBtnText='ยกเลิก'
        destructive
        handleConfirm={() => {
          tools.clear()
          setConfirm(false)
        }}
      />
    </div>
  )
}

/**
 * Colour, extend and delete for the selected line. Floats over the chart's
 * top-left corner so the chart does not move when a line is picked.
 */
export function DrawingSelection({ tools }: { tools: DrawingTools }) {
  const { resolvedTheme } = useTheme()
  const dark = resolvedTheme === 'dark'
  const { selected } = tools
  if (!selected) return null
  const setColor = (color: DrawingColor) => tools.save({ ...selected, color })
  return (
    <div className='absolute top-2 left-2 z-10 flex flex-wrap items-center gap-1 rounded-md border bg-background/90 px-1.5 py-1 shadow-sm backdrop-blur'>
      {DRAWING_COLORS.map((c) => (
        <button
          key={c}
          type='button'
          title={DRAWING_COLOR_LABEL[c]}
          aria-label={`สี ${DRAWING_COLOR_LABEL[c]}`}
          aria-pressed={selected.color === c}
          onClick={() => setColor(c)}
          className={cn(
            'size-5 rounded-full border',
            selected.color === c && 'ring-2 ring-ring ring-offset-1'
          )}
          style={{ background: drawingColorHex(c, dark) }}
        />
      ))}
      {selected.kind === 'trend' && (
        <Button
          type='button'
          size='sm'
          variant={selected.extendRight ? 'default' : 'ghost'}
          className='h-6 px-2 text-xs'
          aria-pressed={selected.extendRight}
          onClick={() =>
            tools.save({ ...selected, extendRight: !selected.extendRight })
          }
        >
          ยืดไปทางขวา
        </Button>
      )}
      <Button
        type='button'
        size='sm'
        variant='ghost'
        className='h-6 px-2 text-destructive'
        title='ลบเส้นนี้ (Delete)'
        onClick={() => tools.remove(selected.id)}
      >
        <Trash2 className='size-4' />
      </Button>
    </div>
  )
}
