'use client'

import { useState } from 'react'
import { BarChart3, Table2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useReveal } from '@/lib/motion'

/** One figure: what it says on the left, what it shows on the right, with the numbers a press away. */
export function ChartCard({
  eyebrow,
  title,
  takeaway,
  controls,
  chart,
  table,
  className,
}: {
  eyebrow: string
  title: string
  takeaway: React.ReactNode
  controls?: React.ReactNode
  chart: React.ReactNode
  table: React.ReactNode
  className?: string
}) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const ref = useReveal<HTMLElement>()
  return (
    <section ref={ref} className={cn('figure reveal grid grid-cols-[minmax(0,1fr)] gap-x-[clamp(2rem,4.5vw,5rem)] gap-y-8 py-16 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]', className)} aria-label={eyebrow}>
      <header className="min-w-0 lg:sticky lg:top-20 lg:self-start">
        <h3 className="font-display text-[clamp(1.5rem,1.15rem+1.1vw,2.05rem)]">{title}</h3>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{takeaway}</p>
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
          {controls}
          <button
            onClick={() => setView(view === 'chart' ? 'table' : 'chart')}
            className="inline-flex items-center gap-1.5 text-[13.5px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            {view === 'chart' ? <Table2 className="size-3.5" /> : <BarChart3 className="size-3.5" />}
            {view === 'chart' ? 'See the numbers' : 'See the chart'}
          </button>
        </div>
      </header>
      <div className="min-w-0">{view === 'chart' ? chart : <div className="overflow-x-auto scrollbar-thin">{table}</div>}</div>
    </section>
  )
}

export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full min-w-[520px] border-separate border-spacing-0 text-sm">
      <thead>
        <tr>
          {head.map((h, i) => (
            <th key={h} className={cn('border-b border-border px-3 py-2 text-left text-xs font-medium text-muted-foreground', i > 0 && 'text-right')}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, ri) => (
          <tr key={ri} className="hover:bg-surface">
            {r.map((c, ci) => (
              <td key={ci} className={cn('border-b border-border px-3 py-2', ci > 0 && 'text-right font-mono text-[13px] tabular-nums')}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Floating tooltip positioned from a pointer event, clamped to its container. */
export function Tooltip({ x, y, children }: { x: number; y: number; children: React.ReactNode }) {
  return (
    <div
      className="pointer-events-none absolute z-20 w-max max-w-[16rem] -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-float animate-in fade-in-0 duration-100"
      style={{ left: x, top: y }}
      role="tooltip"
    >
      {children}
    </div>
  )
}
