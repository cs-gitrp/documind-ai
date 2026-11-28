'use client'

import { useState } from 'react'
import { BarChart3, Table2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useReveal } from '@/lib/motion'

/** Card for one chart: title, takeaway, optional controls, and a chart/table switch. */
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
    <section ref={ref} className={cn('reveal rounded-xl border border-border bg-card shadow-soft', className)}>
      <header className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="label-mono">{eyebrow}</p>
          <h3 className="mt-1.5 text-[15px] font-medium">{title}</h3>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">{takeaway}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          {controls}
          <div className="flex rounded-lg bg-surface-2 p-0.5" role="tablist" aria-label="View">
            {(['chart', 'table'] as const).map((v) => (
              <button
                key={v}
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={cn(
                  'flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-all',
                  view === v ? 'bg-card text-foreground shadow-soft' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {v === 'chart' ? <BarChart3 className="size-3.5" /> : <Table2 className="size-3.5" />}
                <span className="capitalize">{v}</span>
              </button>
            ))}
          </div>
        </div>
      </header>
      <div className="p-5">{view === 'chart' ? chart : <div className="overflow-x-auto scrollbar-thin">{table}</div>}</div>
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
