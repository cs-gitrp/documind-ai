'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { CONFIG_META, CONFIG_ORDER, METRICS, fmt2, fmtMs, type Benchmark, type Metric } from '@/lib/benchmark'
import { ChartCard, DataTable, Tooltip } from './chart-card'

/**
 * The ablation ladder: one horizontal bar per pipeline configuration, in
 * pipeline order, for one metric at a time. Emphasis form: the production
 * configuration in the accent, everything else in the de-emphasis gray.
 */
export function AblationChart({ data }: { data: Benchmark }) {
  const [metric, setMetric] = useState<Metric>('hit@1')
  const [hover, setHover] = useState<{ key: string; x: number; y: number } | null>(null)
  const rows = CONFIG_ORDER.filter((k) => data.configs[k])
  const prod = data.production_config
  const m = METRICS.find((x) => x.id === metric)!

  const controls = (
    <div className="flex rounded-lg bg-surface-2 p-0.5" role="radiogroup" aria-label="Metric">
      {METRICS.map((x) => (
        <button
          key={x.id}
          role="radio"
          aria-checked={metric === x.id}
          title={x.hint}
          onClick={() => setMetric(x.id)}
          className={cn(
            'rounded-md px-2 py-1 font-mono text-[11px] transition-all',
            metric === x.id ? 'bg-card text-foreground shadow-soft' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {x.label}
        </button>
      ))}
    </div>
  )

  const chart = (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <p className="mb-4 text-xs text-muted-foreground">
        <span className="font-mono text-foreground">{m.label}</span> · {m.hint}
      </p>
      <div className="space-y-1">
        {rows.map((key) => {
          const c = data.configs[key]
          const v = c[metric]
          const isProd = key === prod
          const isBug = key === 'hyde_rerank_hyde'
          return (
            <div
              key={key}
              className="group grid grid-cols-1 items-center gap-x-4 gap-y-1 rounded-md px-1 py-1.5 sm:grid-cols-[minmax(150px,200px)_1fr]"
              onMouseMove={(e) => {
                const box = e.currentTarget.parentElement!.parentElement!.getBoundingClientRect()
                setHover({ key, x: e.clientX - box.left, y: e.clientY - box.top })
              }}
              onFocus={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                const box = e.currentTarget.parentElement!.parentElement!.getBoundingClientRect()
                setHover({ key, x: r.left - box.left + r.width / 2, y: r.top - box.top })
              }}
              onBlur={() => setHover(null)}
              tabIndex={0}
              aria-label={`${CONFIG_META[key].short}: ${m.label} ${fmt2(v)}`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className={cn('truncate text-[13px]', isProd ? 'font-medium text-foreground' : 'text-muted-foreground')}>
                  {CONFIG_META[key].short}
                </span>
                {isProd && <span className="rounded-[3px] bg-ink px-1 py-px font-mono text-[9px] uppercase tracking-wide text-ink-foreground">prod</span>}
                {isBug && <span className="rounded-[3px] border border-border px-1 py-px font-mono text-[9px] uppercase tracking-wide text-muted-foreground">old</span>}
              </div>
              <div className="relative h-5">
                {/* hairline grid at 0, .25, .5, .75, 1 */}
                {[0, 25, 50, 75, 100].map((g) => (
                  <span key={g} className="absolute inset-y-0 w-px bg-[var(--viz-grid)]" style={{ left: `${g}%` }} aria-hidden="true" />
                ))}
                <div
                  className="absolute left-0 top-1/2 h-4 -translate-y-1/2 rounded-r-[4px] transition-[width] duration-700 ease-[var(--ease-out-expo)]"
                  style={{ width: `${v * 100}%`, background: isProd ? 'var(--viz-emph)' : 'var(--viz-muted)', opacity: hover && hover.key !== key ? 0.55 : 1 }}
                />
                <span
                  className="absolute top-1/2 -translate-y-1/2 pl-2 font-mono text-xs tabular-nums text-foreground transition-[left] duration-700 ease-[var(--ease-out-expo)]"
                  style={{ left: `min(${v * 100}%, calc(100% - 2.5rem))` }}
                >
                  {fmt2(v)}
                </span>
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-2 grid grid-cols-1 sm:grid-cols-[minmax(150px,200px)_1fr] sm:gap-x-4">
        <span />
        <div className="relative h-4 font-mono text-[10px] text-muted-foreground" aria-hidden="true">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <span key={t} className="absolute -translate-x-1/2" style={{ left: `${t * 100}%` }}>
              {t === 0 ? '0' : t.toFixed(2)}
            </span>
          ))}
        </div>
      </div>
      {hover && (
        <Tooltip x={hover.x} y={hover.y}>
          <p className="font-medium">{CONFIG_META[hover.key].short}</p>
          <p className="mb-1.5 text-muted-foreground">{CONFIG_META[hover.key].detail}</p>
          {METRICS.map((x) => (
            <p key={x.id} className="flex justify-between gap-4 font-mono">
              <span className={x.id === metric ? 'text-foreground' : 'text-muted-foreground'}>{x.label}</span>
              <span>{fmt2(data.configs[hover.key][x.id])}</span>
            </p>
          ))}
          <p className="mt-1 flex justify-between gap-4 border-t border-border pt-1 font-mono text-muted-foreground">
            <span>latency p50</span>
            <span>{fmtMs(data.configs[hover.key].latency_ms_p50)}</span>
          </p>
        </Tooltip>
      )}
    </div>
  )

  const table = (
    <DataTable
      head={['Configuration', 'Hit@1', 'MRR@5', 'Hit@5', 'Recall@5', 'Latency p50']}
      rows={rows.map((k) => {
        const c = data.configs[k]
        return [`${CONFIG_META[k].short}${k === prod ? ' (production)' : ''}`, fmt2(c['hit@1']), fmt2(c['mrr@5']), fmt2(c['hit@5']), fmt2(c['recall@5']), fmtMs(c.latency_ms_p50)]
      })}
    />
  )

  const hyb = data.configs.hybrid
  const rr = data.configs.hybrid_rerank
  return (
    <ChartCard
      eyebrow="Ablation"
      title="What each stage adds"
      takeaway={
        hyb && rr ? (
          <>
            Reranking is the step that matters: the right passage comes first{' '}
            <span className="font-medium text-foreground">{Math.round(rr['hit@1'] * 100)}%</span> of the time, up from{' '}
            {Math.round(hyb['hit@1'] * 100)}% with hybrid search alone.
          </>
        ) : (
          'Each row adds one stage to the row above.'
        )
      }
      controls={controls}
      chart={chart}
      table={table}
    />
  )
}
