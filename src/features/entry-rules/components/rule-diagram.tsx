import { cn } from '@/lib/utils'
import { LINE_LABELS, type LineKey, type RuleStep } from '../lib/rules'
import { candlesFor, priceFor, type Scenario, type Side } from '../lib/scenario'

const BAR = 22
const PAD_L = 10
const PAD_T = 14
const PLOT_H = 210
const LABEL_W = 132
const HEIGHT = PAD_T * 2 + PLOT_H

const LINE_STYLE: Record<
  LineKey,
  { stroke: string; text: string; dash?: string }
> = {
  S: {
    stroke: 'stroke-cyan-500',
    text: 'fill-cyan-600 dark:fill-cyan-400',
  },
  T: {
    stroke: 'stroke-cyan-500',
    text: 'fill-cyan-600 dark:fill-cyan-400',
  },
  B: {
    stroke: 'stroke-violet-500',
    text: 'fill-violet-600 dark:fill-violet-400',
  },
  W: {
    stroke: 'stroke-pink-500',
    text: 'fill-pink-600 dark:fill-pink-400',
    dash: '4 3',
  },
  P: {
    stroke: 'stroke-emerald-500',
    text: 'fill-emerald-600 dark:fill-emerald-400',
  },
  R: {
    stroke: 'stroke-orange-500',
    text: 'fill-orange-600 dark:fill-orange-400',
  },
  S2: {
    stroke: 'stroke-red-500',
    text: 'fill-red-600 dark:fill-red-400',
  },
  slP: {
    stroke: 'stroke-red-500',
    text: 'fill-red-600 dark:fill-red-400',
  },
  tpR: {
    stroke: 'stroke-emerald-500',
    text: 'fill-emerald-600 dark:fill-emerald-400',
  },
  altW: {
    stroke: 'stroke-red-400',
    text: 'fill-red-500/80',
    dash: '3 3',
  },
  altL: {
    stroke: 'stroke-red-400',
    text: 'fill-red-500/80',
    dash: '3 3',
  },
  limit: {
    stroke: 'stroke-yellow-500',
    text: 'fill-yellow-600 dark:fill-yellow-400',
  },
  entry: {
    stroke: 'stroke-yellow-500',
    text: 'fill-yellow-600 dark:fill-yellow-400',
  },
  slStep8: {
    stroke: 'stroke-red-500',
    text: 'fill-red-600 dark:fill-red-400',
    dash: '3 3',
  },
  slWick: {
    stroke: 'stroke-red-500',
    text: 'fill-red-600 dark:fill-red-400',
    dash: '3 3',
  },
  slLow: {
    stroke: 'stroke-red-500',
    text: 'fill-red-600 dark:fill-red-400',
    dash: '3 3',
  },
  tp: {
    stroke: 'stroke-emerald-500',
    text: 'fill-emerald-600 dark:fill-emerald-400',
    dash: '3 3',
  },
}

function cx(i: number): number {
  return PAD_L + i * BAR + BAR / 2
}

/** Spread label positions so they do not overlap (min 11px apart). */
function spreadLabels(ys: number[]): number[] {
  const order = ys.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0])
  const out = [...ys]
  let last = -Infinity
  for (const [v, i] of order) {
    const pos = Math.max(v, last + 11)
    out[i] = pos
    last = pos
  }
  return out
}

export function RuleDiagram({
  step,
  side,
  scenario: sc,
  className,
}: {
  step: RuleStep
  side: Side
  scenario: Scenario
  className?: string
}) {
  const REF = sc.ref
  const PLOT_W = PAD_L + sc.candles.length * BAR
  const WIDTH = PLOT_W + LABEL_W
  const y = (p: number) =>
    PAD_T + ((sc.priceMax - p) / (sc.priceMax - sc.priceMin)) * PLOT_H
  const candles = candlesFor(sc, side).slice(0, step.upto + 1)
  const lineYs = step.lines.map((k) => y(priceFor(sc, side, sc.levels[k] ?? 0)))
  const labelYs = spreadLabels(lineYs)
  const lowL = y(priceFor(sc, side, sc.levels.L))
  const lineS2 = y(priceFor(sc, side, sc.levels.S2))

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className={cn('h-auto w-full', className)}
      role='img'
      aria-label={`รูปข้อ ${step.num}`}
    >
      {/* Highlight behind the bars of this step */}
      {step.highlight.map((i) => {
        const c = candles[i]
        if (!c) return null
        const top = y(c.high) - 6
        const bottom = y(c.low) + 6
        return (
          <rect
            key={`hl-${i}`}
            x={cx(i) - BAR / 2 + 1}
            y={top}
            width={BAR - 2}
            height={bottom - top}
            rx={4}
            className='fill-amber-400/20 stroke-amber-500'
            strokeWidth={1}
          />
        )
      })}

      {/* Lines */}
      {step.lines.map((k, j) => {
        const st = LINE_STYLE[k]
        const ly = lineYs[j]
        return (
          <g key={k}>
            <line
              x1={cx(sc.lineFrom[k] ?? REF) - BAR / 2}
              x2={PLOT_W + 4}
              y1={ly}
              y2={ly}
              className={st.stroke}
              strokeWidth={1.5}
              strokeDasharray={st.dash}
            />
            <text
              x={PLOT_W + 8}
              y={labelYs[j] + 4}
              className={cn('text-[11px]', st.text)}
            >
              {LINE_LABELS[k][side]}
            </text>
          </g>
        )
      })}

      {/* Candles */}
      {candles.map((c, i) => {
        const up = c.close >= c.open
        const bodyTop = y(Math.max(c.open, c.close))
        const bodyH = Math.max(1.5, y(Math.min(c.open, c.close)) - bodyTop)
        const color = up
          ? 'fill-emerald-500 stroke-emerald-600'
          : 'fill-rose-500 stroke-rose-600'
        return (
          <g key={i} className={color}>
            <line
              x1={cx(i)}
              x2={cx(i)}
              y1={y(c.high)}
              y2={y(c.low)}
              strokeWidth={1.5}
            />
            <rect
              x={cx(i) - 6}
              y={bodyTop}
              width={12}
              height={bodyH}
              strokeWidth={1}
            />
          </g>
        )
      })}

      {/* Reference label */}
      {candles[REF] && (
        <text
          x={cx(REF)}
          y={
            side === 'buy'
              ? y(candles[REF].high) - 10
              : y(candles[REF].low) + 20
          }
          textAnchor='middle'
          className='fill-muted-foreground text-[10px]'
        >
          อ้างอิง
        </text>
      )}

      {/* Step number over the highlighted bar */}
      {step.num > 0 &&
        (() => {
          const i = step.highlight[step.highlight.length - 1]
          const c = candles[i]
          const by = side === 'buy' ? y(c.high) - 18 : y(c.low) + 18
          return (
            <g>
              <circle cx={cx(i)} cy={by} r={8} className='fill-amber-500' />
              <text
                x={cx(i)}
                y={by + 4}
                textAnchor='middle'
                className='fill-white text-[11px] font-bold'
              >
                {step.num}
              </text>
            </g>
          )
        })()}

      {/* Marks */}
      {step.marks?.map((m) => {
        if (m.key === 'L') {
          const ty = side === 'buy' ? lowL + 14 : lowL - 6
          return (
            <text
              key={`m-${m.key}`}
              x={cx(m.idx)}
              y={ty}
              textAnchor='middle'
              className='fill-foreground text-[11px] font-semibold'
            >
              {m.text[side]}
            </text>
          )
        }
        const x = cx(m.idx) + 16
        const y1 = side === 'buy' ? lowL + 18 : lowL - 18
        const y2 = side === 'buy' ? lineS2 - 3 : lineS2 + 3
        return (
          <g key={`m-${m.key}`} className='stroke-red-500'>
            <line x1={x} x2={x} y1={y1} y2={y2} strokeWidth={1.2} />
            <line x1={x - 5} x2={x + 5} y1={y2} y2={y2} strokeWidth={1.5} />
            <text
              x={x + 6}
              y={(y1 + y2) / 2 + 4}
              className='fill-red-600 stroke-none text-[11px] dark:fill-red-400'
            >
              ✕ {m.text[side]}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
