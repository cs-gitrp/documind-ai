'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { CONFIG_META, CONFIG_ORDER, TYPE_LABELS, fmt2, type Benchmark } from '@/lib/benchmark'
import { ChartCard, DataTable, Tooltip } from './chart-card'

// Sequential ramp (one hue, light → dark), validated per theme in globals.css.
const STEPS = [0.6, 0.7, 0.8, 0.9] // bin edges for evidence recall
const binOf = (v: number) => STEPS.filter((s) => v >= s).length + 1 // 1..5

/** Evidence recall@5 per question type × configuration. */
export function TypeHeatmap({ data }: { data: Benchmark }) {
  const [hover, setHover] = useState<{ t: string; k: string; x: number; y: number } | null>(null)
  const keys = CONFIG_ORDER.filter((k) => data.configs[k])
  const types = Object.keys(data.configs[keys[0]].by_type).sort((a, b) =>
    a === 'multi_hop' ? 1 : b === 'multi_hop' ? -1 : a.localeCompare(b),
  )

  const chart = (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <div className="overflow-x-auto scrollbar-thin">
        <div className="grid min-w-[560px] gap-[2px]" style={{ gridTemplateColumns: `minmax(96px,120px) repeat(${keys.length}, minmax(0,1fr))` }}>
          <span />
          {keys.map((k) => (
            <span key={k} className={cn('px-1 pb-1.5 text-center text-[11px] leading-tight', k === data.production_config ? 'font-medium text-foreground' : 'text-muted-foreground')}>
              {CONFIG_META[k].short}
            </span>
          ))}
          {types.map((t) => (
            <div key={t} className="contents">
              <span className="flex items-center pr-2 text-[13px] text-muted-foreground">
                {TYPE_LABELS[t] || t}
                <span className="ml-1.5 font-mono text-[10px] text-muted-foreground/70">n={data.configs[keys[0]].by_type[t].n}</span>
              </span>
              {keys.map((k) => {
                const v = data.configs[k].by_type[t]?.['recall@5'] ?? 0
                const bin = binOf(v)
                return (
                  <button
                    key={k}
                    className="h-10 rounded-[4px] outline-none transition-transform hover:scale-[1.04] focus-visible:ring-2 focus-visible:ring-ring"
                    style={{ background: `var(--viz-seq-${bin})` }}
                    aria-label={`${TYPE_LABELS[t]}, ${CONFIG_META[k].short}: recall ${fmt2(v)}`}
                    onMouseEnter={(e) => {
                      const r = e.currentTarget.getBoundingClientRect()
                      const box = e.currentTarget.closest('.relative')!.getBoundingClientRect()
                      setHover({ t, k, x: r.left - box.left + r.width / 2, y: r.top - box.top })
                    }}
                    onFocus={(e) => {
                      const r = e.currentTarget.getBoundingClientRect()
                      const box = e.currentTarget.closest('.relative')!.getBoundingClientRect()
                      setHover({ t, k, x: r.left - box.left + r.width / 2, y: r.top - box.top })
                    }}
                    onBlur={() => setHover(null)}
                  />
                )
              })}
            </div>
          ))}
        </div>
      </div>
      {/* scale legend */}
      <div className="mt-4 flex items-center gap-2 text-[11px] text-muted-foreground">
        <span>Evidence recall@5</span>
        <div className="flex gap-[2px]">
          {[1, 2, 3, 4, 5].map((b) => (
            <span key={b} className="h-2.5 w-7 rounded-[2px]" style={{ background: `var(--viz-seq-${b})` }} />
          ))}
        </div>
        <span className="font-mono">&lt;0.6 · 0.6 · 0.7 · 0.8 · ≥0.9</span>
      </div>
      {hover && (
        <Tooltip x={hover.x} y={hover.y}>
          <p className="font-medium">
            {TYPE_LABELS[hover.t]} · {CONFIG_META[hover.k].short}
          </p>
          <p className="mt-0.5 font-mono text-muted-foreground">
            recall@5 {fmt2(data.configs[hover.k].by_type[hover.t]['recall@5'])} · hit@5 {fmt2(data.configs[hover.k].by_type[hover.t]['hit@5'])}
          </p>
        </Tooltip>
      )}
    </div>
  )

  const table = (
    <DataTable
      head={['Question type', ...keys.map((k) => CONFIG_META[k].short)]}
      rows={types.map((t) => [`${TYPE_LABELS[t] || t} (n=${data.configs[keys[0]].by_type[t].n})`, ...keys.map((k) => fmt2(data.configs[k].by_type[t]?.['recall@5'] ?? 0))])}
    />
  )

  const mh = (k: string) => data.configs[k]?.by_type.multi_hop?.['recall@5']
  return (
    <ChartCard
      eyebrow="By question type"
      title="Where each configuration struggles"
      takeaway={
        mh('hybrid') !== undefined && mh('hybrid_rerank') !== undefined
          ? `Multi-hop questions need two passages. Reranking pushes the single best one up and drops multi-hop recall from ${fmt2(mh('hybrid')!)} to ${fmt2(mh('hybrid_rerank')!)}. Splitting such questions into parts is the next agent upgrade.`
          : 'Stronger colour means higher recall.'
      }
      chart={chart}
      table={table}
    />
  )
}
