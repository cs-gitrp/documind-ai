'use client'

import { useState } from 'react'
import type { Source, VisualAnswer } from '@/lib/types'
import { Chips, type Cite } from './visual-answer'

type ChartAnswer = Extract<VisualAnswer, { kind: 'chart' }>

const W = 640
const H = 240
const PAD = { top: 16, right: 16, bottom: 34, left: 52 }

/** "Nice" ticks (steps of 1, 2, 2.5, 5 x 10^n) covering [min, max]. */
function ticks(min: number, max: number): number[] {
  if (max <= min) return [min, min + 1]
  const raw = (max - min) / 4
  const p = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? raw
  const start = Math.floor(min / step) * step
  const out = []
  for (let v = start; v <= max + step * 0.001; v += step) out.push(+v.toFixed(10))
  if (out[out.length - 1] < max) out.push(+(out[out.length - 1] + step).toFixed(10))
  return out
}

const fmt = (v: number) => (Math.abs(v) >= 1000 ? v.toLocaleString() : String(+v.toFixed(2)))

/**
 * S5: one measure from the document as a bar chart (categories) or line chart (periods). Every value is the
 * number written in its cited passage (checked on the server); hover any mark for the value as written and its
 * source. Single series: the title names it, so no legend.
 */
export function ChartView({ v, sources, onCite }: { v: ChartAnswer; sources: Source[]; onCite?: Cite }) {
  const [hover, setHover] = useState<number | null>(null)
  const [asTable, setAsTable] = useState(false)
  const n = v.points.length
  const values = v.points.map((p) => p.value)
  // Bars start at zero (their length is the value); a line shows change, so its axis fits the data.
  const lo = v.chart === 'bar' ? 0 : Math.min(...values) - (Math.max(...values) - Math.min(...values)) * 0.15
  const yTicks = ticks(Math.max(0, lo), Math.max(...values))
  const yMin = yTicks[0]
  const yMax = yTicks[yTicks.length - 1]
  const iw = W - PAD.left - PAD.right
  const ih = H - PAD.top - PAD.bottom
  const y = (val: number) => PAD.top + ih - ((val - yMin) / (yMax - yMin)) * ih
  const band = iw / n
  const x = (i: number) => PAD.left + band * i + band / 2
  const barW = Math.min(56, band * 0.6)
  const h = hover !== null ? v.points[hover] : null

  return (
    <div>
      <div className="mb-1 flex items-center gap-2 px-1 text-xs text-muted-foreground">
        <span>
          {v.measure}
          {v.unit ? ` (${v.unit})` : ''}
        </span>
        <span className="ml-auto inline-flex rounded-md bg-surface p-0.5" role="radiogroup" aria-label="Show as">
          {(['Chart', 'Table'] as const).map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={(m === 'Table') === asTable}
              onClick={() => setAsTable(m === 'Table')}
              className={(m === 'Table') === asTable ? 'rounded bg-card px-2 py-0.5 text-foreground shadow-soft' : 'px-2 py-0.5 hover:text-foreground'}
            >
              {m}
            </button>
          ))}
        </span>
      </div>
      {asTable ? (
        <table className="w-full border-collapse text-[13.5px]">
          <tbody>
            {v.points.map((p, i) => (
              <tr key={i} className="border-b border-border last:border-0">
                <td className="py-1.5 pr-3">{p.label}</td>
                <td className="py-1.5 text-right tabular-nums">
                  {p.text}
                  <Chips cites={p.cites} sources={sources} onCite={onCite} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${v.title}: ${v.points.map((p) => `${p.label} ${p.text}`).join(', ')}`}>
            {yTicks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--viz-grid)" />
                <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">
                  {fmt(t)}
                </text>
              </g>
            ))}
            {v.points.map((p, i) => (
              <text key={i} x={x(i)} y={H - PAD.bottom + 18} textAnchor="middle" className="fill-muted-foreground text-[11px]">
                {p.label.length > 14 ? `${p.label.slice(0, 13)}…` : p.label}
              </text>
            ))}
            {v.chart === 'bar' ? (
              v.points.map((p, i) => {
                const top = y(p.value)
                const hgt = Math.max(1, PAD.top + ih - top)
                const r = Math.min(4, hgt / 2)
                const x0 = x(i) - barW / 2
                // Rounded only at the data end (top), square at the baseline.
                const d = `M${x0},${PAD.top + ih} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x0 + barW - r} Q${x0 + barW},${top} ${x0 + barW},${top + r} V${PAD.top + ih} Z`
                return <path key={i} d={d} fill="var(--map-1)" opacity={hover === null || hover === i ? 1 : 0.45} />
              })
            ) : (
              <>
                <polyline points={v.points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} fill="none" stroke="var(--map-1)" strokeWidth={2} strokeLinejoin="round" />
                {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + ih} stroke="var(--viz-muted)" strokeDasharray="3 3" />}
                {v.points.map((p, i) => (
                  <circle key={i} cx={x(i)} cy={y(p.value)} r={hover === i ? 5 : 4} fill="var(--map-1)" stroke="var(--card)" strokeWidth={2} />
                ))}
              </>
            )}
            {/* Hit targets: the whole column, bigger than the mark. */}
            {v.points.map((_, i) => (
              <rect key={i} x={PAD.left + band * i} y={PAD.top} width={band} height={ih} fill="transparent" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
            ))}
          </svg>
          {h && hover !== null && (
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs shadow-float"
              style={{ left: `${(x(hover) / W) * 100}%`, top: `${((y(h.value) - 10) / H) * 100}%` }}
            >
              <p className="text-muted-foreground">{h.label}</p>
              <p className="font-medium tabular-nums">
                {h.text} <span className="font-mono text-[10.5px] text-muted-foreground">[{h.cites.join('][')}]</span>
              </p>
            </div>
          )}
          <p className="mt-1 px-1 text-[11px] text-muted-foreground">
            Sources:
            {v.points.map((p, i) => (
              <span key={i} className="ml-1">
                {p.label}
                <Chips cites={p.cites} sources={sources} onCite={onCite} />
              </span>
            ))}
          </p>
        </div>
      )}
    </div>
  )
}
