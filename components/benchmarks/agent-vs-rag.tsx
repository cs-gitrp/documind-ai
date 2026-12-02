'use client'

import { cn } from '@/lib/utils'
import { TYPE_LABELS, type Benchmark, type PairedDelta } from '@/lib/benchmark'
import { ChartCard, DataTable } from './chart-card'

const pct = (v: number) => `${Math.round(v * 100)}%`
const pts = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v * 100))}`

type Row = PairedDelta & { key: string; label: string }

/**
 * Forest plot of agent − RAG, paired per question: dot = mean difference, line =
 * 95% bootstrap interval. Emphasis only where the interval excludes zero, so a big
 * gap on a tiny subgroup still reads as uncertain unless it survives the test.
 */
export function AgentVsRag({ data }: { data: Benchmark }) {
  const c = data.answers_compare
  if (!c) return null

  const metrics: Row[] = c.metrics.map((m) => ({ ...m, key: m.metric, label: m.label }))
  const types: Row[] = c.by_type.map((t) => ({ ...t, key: `type-${t.type}`, label: TYPE_LABELS[t.type] ?? t.type }))
  const all = [...metrics, ...types]
  const span = Math.max(0.3, ...all.map((r) => Math.max(Math.abs(r.lo), Math.abs(r.hi)))) * 1.1
  const pos = (v: number) => `${50 + (v / span) * 50}%`
  const ticks = [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6].filter((t) => Math.abs(t) <= span)

  const line = (r: Row) => {
    const color = r.significant ? 'var(--viz-emph)' : 'var(--viz-muted)'
    const tip = `${r.label}: RAG ${pct(r.rag)} → agent ${pct(r.agent)} (n=${r.n}). Difference ${pts(r.delta)} pts, 95% CI ${pts(r.lo)} to ${pts(r.hi)}.`
    return (
      <div key={r.key} title={tip} className="group grid grid-cols-1 items-center gap-x-4 gap-y-1 rounded-md px-1 py-1.5 hover:bg-surface-2/60 sm:grid-cols-[minmax(170px,230px)_1fr_8.5rem]">
        <div className="min-w-0 text-[13px]">
          <span className={r.significant ? 'font-medium text-foreground' : 'text-muted-foreground'}>{r.label}</span>
          <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">n={r.n}</span>
        </div>
        <div className="relative h-6" role="img" aria-label={tip}>
          {ticks.map((t) => (
            <span key={t} className={cn('absolute inset-y-0 w-px', t === 0 ? 'bg-foreground/35' : 'bg-[var(--viz-grid)]')} style={{ left: pos(t) }} />
          ))}
          <span
            className="absolute top-1/2 h-[2px] -translate-y-1/2 rounded-full transition-all duration-700 ease-[var(--ease-out-expo)]"
            style={{ left: pos(r.lo), width: `calc(${pos(r.hi)} - ${pos(r.lo)})`, background: color }}
          />
          {[r.lo, r.hi].map((v, i) => (
            <span key={i} className="absolute top-1/2 h-2.5 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: pos(v), background: color }} />
          ))}
          <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card transition-all duration-700" style={{ left: pos(r.delta), background: color }} />
        </div>
        <div className="flex items-baseline justify-between gap-2 sm:justify-end">
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {pct(r.rag)} → {pct(r.agent)}
          </span>
          <span className={cn('w-9 text-right font-mono text-xs tabular-nums', r.significant ? 'text-foreground' : 'text-muted-foreground')}>{pts(r.delta)}</span>
        </div>
      </div>
    )
  }

  const chart = (
    <div>
      <p className="label-mono mb-1">All questions</p>
      <div>{metrics.map(line)}</div>
      <p className="label-mono mb-1 mt-5">Correctness by question type</p>
      <div>{types.map(line)}</div>
      <div className="mt-1 grid grid-cols-1 sm:grid-cols-[minmax(170px,230px)_1fr_8.5rem] sm:gap-x-4">
        <span />
        <div className="relative h-4 font-mono text-[10px] text-muted-foreground" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} className="absolute -translate-x-1/2" style={{ left: pos(t) }}>
              {t === 0 ? '0' : pts(t)}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        Dot: agent minus single-pass RAG, in points, on the same questions with the same judge ({c.judge.join(', ')}). Line: 95% interval from
        10,000 paired bootstrap resamples; highlighted only when it excludes zero. Both decline {c.unanswerable.agent_abstained}/{c.unanswerable.n} and{' '}
        {c.unanswerable.rag_abstained}/{c.unanswerable.n} unanswerable questions.
      </p>
    </div>
  )

  const table = (
    <DataTable
      head={['Measure', 'n', 'RAG', 'Agent', 'Difference', '95% CI', 'Verdict']}
      rows={all.map((r) => [r.label, String(r.n), pct(r.rag), pct(r.agent), `${pts(r.delta)} pts`, `${pts(r.lo)} to ${pts(r.hi)}`, r.significant ? 'significant' : 'not significant'])}
    />
  )

  const real = all.filter((r) => r.significant && r.delta > 0)
  const overall = c.metrics.find((m) => m.metric === 'correctness')
  const { agent_better, agent_worse } = c.correctness_changes
  return (
    <ChartCard
      eyebrow="Agent vs RAG"
      title="Does the agent answer better than one retrieval pass?"
      takeaway={
        <>
          {real.length
            ? `Only on ${real.map((r) => r.label.toLowerCase()).join(', ')} questions is the gain real (${real.map((r) => `${pct(r.rag)} → ${pct(r.agent)}`).join(', ')}).`
            : 'No difference survives the significance test.'}{' '}
          {overall && `Overall correctness ${pct(overall.rag)} → ${pct(overall.agent)} is within noise. `}
          It flipped {agent_better.length} answers to correct and {agent_worse.length} to wrong, at the cost of about three LLM calls per question instead of one.
        </>
      }
      chart={chart}
      table={table}
    />
  )
}
