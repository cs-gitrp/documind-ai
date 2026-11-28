'use client'

import { cn } from '@/lib/utils'
import { fmt2, fmtMs, signed, type Benchmark, type SweepRow } from '@/lib/benchmark'
import { ChartCard, DataTable } from './chart-card'

function Rows({ title, rows, label, isProd, maxLatency }: { title: string; rows: SweepRow[]; label: (r: SweepRow) => string; isProd: (r: SweepRow) => boolean; maxLatency: number }) {
  return (
    <div>
      <p className="label-mono mb-2">{title}</p>
      <div className="space-y-1">
        {rows.map((r) => {
          const prod = isProd(r)
          const ci = r.vs_production?.['hit@1']
          return (
            <div key={label(r)} className="grid grid-cols-[5.5rem_1fr] items-center gap-x-3 gap-y-1 py-1.5 sm:grid-cols-[6.5rem_1fr_10.5rem]">
              <span className={cn('text-[13px]', prod ? 'font-medium text-foreground' : 'text-muted-foreground')}>
                {label(r)}
                {prod && <span className="ml-1.5 rounded-[3px] bg-ink px-1 py-px align-middle font-mono text-[9px] uppercase text-ink-foreground">prod</span>}
              </span>
              <div className="relative h-4">
                <div
                  className="absolute left-0 top-1/2 h-3.5 -translate-y-1/2 rounded-r-[4px]"
                  style={{ width: `${(r.latency_ms_p50 / maxLatency) * 100}%`, background: prod ? 'var(--viz-emph)' : 'var(--viz-muted)' }}
                />
                <span className="absolute top-1/2 -translate-y-1/2 pl-1.5 font-mono text-[11px] tabular-nums" style={{ left: `min(${(r.latency_ms_p50 / maxLatency) * 100}%, calc(100% - 3rem))` }}>
                  {fmtMs(r.latency_ms_p50)}
                </span>
              </div>
              <span className="col-span-2 font-mono text-[11px] text-muted-foreground sm:col-span-1 sm:text-right">
                Hit@1 <span className="text-foreground">{fmt2(r['hit@1'])}</span>
                {ci ? (
                  <span className={ci.significant ? 'text-foreground' : ''}> · {signed(ci.mean)}{ci.significant ? '' : ' (n.s.)'}</span>
                ) : (
                  <span> · baseline</span>
                )}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Chunk-size and rerank-pool sweeps: latency bars with quality and its significance. */
export function SensitivityCard({ data }: { data: Benchmark }) {
  const sweep = data.sweep
  if (!sweep) return null
  const chunks = sweep.chunk_size.filter((r) => r.rerank)
  const pools = sweep.rerank_pool
  const maxLatency = Math.max(...chunks.map((r) => r.latency_ms_p50), ...pools.map((r) => r.latency_ms_p50))
  const c512 = chunks.find((r) => r.chunk_size === 512)
  const c1024 = chunks.find((r) => r.chunk_size === 1024)
  const p40 = pools.find((r) => r.pool === data.top_k * 8)

  const chart = (
    <div className="grid gap-8 lg:grid-cols-2">
      <Rows title="Chunk size (with reranking)" rows={chunks} label={(r) => `${r.chunk_size} chars`} isProd={(r) => r.chunk_size === data.chunk_size} maxLatency={maxLatency} />
      <Rows title="Rerank pool (candidates re-scored)" rows={pools} label={(r) => `top ${r.pool}`} isProd={(r) => r.pool === data.top_k * 4} maxLatency={maxLatency} />
      <p className="text-xs leading-relaxed text-muted-foreground lg:col-span-2">
        Bars: retrieval latency (p50, CPU). Differences are Hit@1 versus production on the same {sweep.n_questions} questions; “n.s.” marks a difference whose 95% interval crosses zero.
      </p>
    </div>
  )

  const table = (
    <DataTable
      head={['Setting', 'Hit@1', 'MRR@5', 'Hit@5', 'Multi-hop recall', 'Latency', 'Δ Hit@1 vs prod']}
      rows={[
        ...chunks.map((r) => [`${r.chunk_size}-char chunks`, fmt2(r['hit@1']), fmt2(r['mrr@5']), fmt2(r['hit@5']), r['multi_hop_recall@5'] != null ? fmt2(r['multi_hop_recall@5']!) : '–', fmtMs(r.latency_ms_p50), r.vs_production ? `${signed(r.vs_production['hit@1'].mean)}${r.vs_production['hit@1'].significant ? '' : ' (n.s.)'}` : 'baseline']),
        ...pools.map((r) => [`rerank top ${r.pool}`, fmt2(r['hit@1']), fmt2(r['mrr@5']), fmt2(r['hit@5']), r['multi_hop_recall@5'] != null ? fmt2(r['multi_hop_recall@5']!) : '–', fmtMs(r.latency_ms_p50), r.vs_production ? `${signed(r.vs_production['hit@1'].mean)}${r.vs_production['hit@1'].significant ? '' : ' (n.s.)'}` : 'baseline']),
      ]}
    />
  )

  return (
    <ChartCard
      eyebrow="Tuning"
      title="Where the reranker’s time goes"
      takeaway={
        c512 && c1024
          ? `The cross-encoder reads every candidate, so its cost tracks how much text it re-scores. Halving chunk size cuts latency from ${fmtMs(c1024.latency_ms_p50)} to ${fmtMs(c512.latency_ms_p50)}${
              c512.vs_production && !c512.vs_production['hit@1'].significant ? ' with no significant change in Hit@1' : ''
            }${p40 && p40.vs_production && p40.vs_production['hit@1'].mean === 0 ? '; doubling the pool doubles the cost and changes nothing.' : '.'}`
          : 'How chunk size and rerank pool trade latency for quality.'
      }
      chart={chart}
      table={table}
    />
  )
}
