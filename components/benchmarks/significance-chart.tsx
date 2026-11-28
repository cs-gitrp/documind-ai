'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { CONFIG_META, signed, type Benchmark, type Metric } from '@/lib/benchmark'
import { ChartCard, DataTable } from './chart-card'

/**
 * Forest plot: each pipeline step's effect (difference vs the step it builds on)
 * with its paired-bootstrap 95% interval. An interval that crosses zero means
 * the benchmark can't tell the difference from noise.
 */
export function SignificanceChart({ data }: { data: Benchmark }) {
  const [metric, setMetric] = useState<Metric>('hit@1')
  const comps = (data.comparisons ?? []).filter((c) => c.metric === metric)
  if (!comps.length) return null

  const span = Math.max(0.3, ...comps.map((c) => Math.max(Math.abs(c.lo), Math.abs(c.hi)))) * 1.1
  const pos = (v: number) => `${50 + (v / span) * 50}%`
  const ticks = [-0.4, -0.2, 0, 0.2, 0.4].filter((t) => Math.abs(t) <= span)

  const controls = (
    <div className="flex rounded-lg bg-surface-2 p-0.5" role="radiogroup" aria-label="Metric">
      {(['hit@1', 'mrr@5', 'hit@5'] as Metric[]).map((m) => (
        <button
          key={m}
          role="radio"
          aria-checked={metric === m}
          onClick={() => setMetric(m)}
          className={cn('rounded-md px-2 py-1 font-mono text-[11px] transition-all', metric === m ? 'bg-card text-foreground shadow-soft' : 'text-muted-foreground hover:text-foreground')}
        >
          {m === 'hit@1' ? 'Hit@1' : m === 'mrr@5' ? 'MRR@5' : 'Hit@5'}
        </button>
      ))}
    </div>
  )

  const chart = (
    <div>
      <div className="space-y-1">
        {comps.map((c) => (
          <div key={`${c.a}-${c.b}`} className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[minmax(170px,230px)_1fr_7.5rem]">
            <div className="min-w-0 text-[13px]">
              <span className={c.significant ? 'font-medium text-foreground' : 'text-muted-foreground'}>{CONFIG_META[c.a]?.short}</span>
              <span className="text-muted-foreground"> vs {CONFIG_META[c.b]?.short}</span>
            </div>
            <div className="relative h-6" role="img" aria-label={`${signed(c.mean)} (95% CI ${signed(c.lo)} to ${signed(c.hi)})`}>
              {ticks.map((t) => (
                <span key={t} className={cn('absolute inset-y-0 w-px', t === 0 ? 'bg-foreground/35' : 'bg-[var(--viz-grid)]')} style={{ left: pos(t) }} />
              ))}
              {/* interval whisker */}
              <span
                className="absolute top-1/2 h-[2px] -translate-y-1/2 rounded-full transition-all duration-700 ease-[var(--ease-out-expo)]"
                style={{ left: pos(c.lo), width: `calc(${pos(c.hi)} - ${pos(c.lo)})`, background: c.significant ? 'var(--viz-emph)' : 'var(--viz-muted)' }}
              />
              {[c.lo, c.hi].map((v, i) => (
                <span key={i} className="absolute top-1/2 h-2.5 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-700" style={{ left: pos(v), background: c.significant ? 'var(--viz-emph)' : 'var(--viz-muted)' }} />
              ))}
              {/* point estimate with surface ring */}
              <span
                className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card transition-all duration-700 ease-[var(--ease-out-expo)]"
                style={{ left: pos(c.mean), background: c.significant ? 'var(--viz-emph)' : 'var(--viz-muted)' }}
              />
            </div>
            <div className="flex items-baseline justify-between gap-2 sm:justify-end">
              <span className="font-mono text-xs tabular-nums">{signed(c.mean)}</span>
              <span className={cn('text-[11px]', c.significant ? 'text-foreground' : 'text-muted-foreground')}>{c.significant ? 'real' : 'within noise'}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-1 sm:grid-cols-[minmax(170px,230px)_1fr_7.5rem] sm:gap-x-4">
        <span />
        <div className="relative h-4 font-mono text-[10px] text-muted-foreground" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} className="absolute -translate-x-1/2" style={{ left: pos(t) }}>
              {t === 0 ? '0' : signed(t, 1)}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        Dot: difference in {metric === 'hit@1' ? 'Hit@1' : metric === 'mrr@5' ? 'MRR@5' : 'Hit@5'} on the same {data.n_questions} questions. Line: 95% interval from 10,000 paired bootstrap
        resamples. If it crosses zero, the benchmark can’t distinguish the difference from noise.
      </p>
    </div>
  )

  const table = (
    <DataTable
      head={['Comparison', 'Difference', '95% CI low', '95% CI high', 'Verdict']}
      rows={comps.map((c) => [`${CONFIG_META[c.a]?.short} vs ${CONFIG_META[c.b]?.short}`, signed(c.mean), signed(c.lo), signed(c.hi), c.significant ? 'significant' : 'not significant'])}
    />
  )

  const sig = comps.filter((c) => c.significant).length
  return (
    <ChartCard
      eyebrow="Is it real?"
      title="Which differences survive a significance test"
      takeaway={`${sig} of ${comps.length} steps show a real effect at 95% confidence. With ${data.n_questions} questions, one question moves Hit@1 by ${(100 / data.n_questions).toFixed(1)} points, so small gaps are read with care.`}
      controls={controls}
      chart={chart}
      table={table}
    />
  )
}
