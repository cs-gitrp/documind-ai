'use client'

import { useEffect, useRef, useState } from 'react'
import { CONFIG_META, CONFIG_ORDER, fmt2, fmtMs, type Benchmark } from '@/lib/benchmark'
import { ChartCard, DataTable, Tooltip } from './chart-card'

// Label placement per point (dx, dy in px, text-anchor), so near-identical points don't collide.
const LABEL: Record<string, [number, number, 'start' | 'end' | 'middle']> = {
  dense: [10, 14, 'start'],
  bm25: [-10, -10, 'end'],
  hybrid: [10, 4, 'start'],
  hybrid_rerank: [-12, -12, 'end'],
  hyde_rerank_q: [-12, 20, 'end'],
  hyde_rerank_hyde: [-12, 4, 'end'],
}

/** Quality (MRR@5) against retrieval latency on a log scale: one axis per measure. */
export function TradeoffScatter({ data }: { data: Benchmark }) {
  const wrap = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(640)
  const [hover, setHover] = useState<string | null>(null)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(300, e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const keys = CONFIG_ORDER.filter((k) => data.configs[k])
  const H = 300
  const pad = { l: 44, r: 16, t: 16, b: 36 }
  const lat = keys.map((k) => data.configs[k].latency_ms_p50)
  const xMin = Math.log10(Math.max(1, Math.min(...lat) * 0.6))
  const xMax = Math.log10(Math.max(...lat) * 1.6)
  const yMin = 0.5
  const yMax = 1
  const x = (ms: number) => pad.l + ((Math.log10(ms) - xMin) / (xMax - xMin)) * (w - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - (v - yMin) / (yMax - yMin)) * (H - pad.t - pad.b)
  const xTicks = [1, 10, 100, 1000, 10000].filter((t) => Math.log10(t) >= xMin && Math.log10(t) <= xMax)
  const yTicks = [0.5, 0.6, 0.7, 0.8, 0.9, 1]
  const prod = data.production_config

  const chart = (
    <div ref={wrap} className="relative" onMouseLeave={() => setHover(null)}>
      <svg width={w} height={H} className="block overflow-visible" role="img" aria-label="Retrieval quality versus latency for each configuration">
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke="var(--viz-grid)" />
            <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground font-mono" fontSize="10">
              {t.toFixed(1)}
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={pad.t} y2={H - pad.b} stroke="var(--viz-grid)" />
            <text x={x(t)} y={H - pad.b + 16} textAnchor="middle" className="fill-muted-foreground font-mono" fontSize="10">
              {fmtMs(t)}
            </text>
          </g>
        ))}
        <text x={w - pad.r} y={H - 4} textAnchor="end" className="fill-muted-foreground" fontSize="11">
          Retrieval latency (p50, log scale) →
        </text>
        <text x={pad.l} y={pad.t - 4} className="fill-muted-foreground" fontSize="11">
          ↑ MRR@5
        </text>

        {[...keys.filter((k) => k !== prod), prod].filter((k) => data.configs[k]).map((k) => {
          const c = data.configs[k]
          const cx = x(c.latency_ms_p50)
          const cy = y(c['mrr@5'])
          const isProd = k === prod
          const [dx, dy, anchor] = LABEL[k] ?? [10, 4, 'start']
          const dim = hover && hover !== k
          return (
            <g
              key={k}
              onMouseEnter={() => setHover(k)}
              onFocus={() => setHover(k)}
              onBlur={() => setHover(null)}
              tabIndex={0}
              role="button"
              aria-label={`${CONFIG_META[k].short}: MRR ${fmt2(c['mrr@5'])}, ${fmtMs(c.latency_ms_p50)}`}
              className="cursor-default outline-none"
              style={{ opacity: dim ? 0.45 : 1, transition: 'opacity 200ms' }}
            >
              <circle cx={cx} cy={cy} r={14} fill="transparent" />
              <circle cx={cx} cy={cy} r={isProd ? 6 : 5} fill={isProd ? 'var(--viz-emph)' : 'var(--viz-muted)'} stroke="var(--card)" strokeWidth={2} />
              <text x={cx + dx} y={cy + dy} textAnchor={anchor} fontSize="11.5" className={isProd ? 'fill-foreground font-medium' : 'fill-muted-foreground'}>
                {CONFIG_META[k].short}
              </text>
            </g>
          )
        })}
      </svg>
      {hover && (
        <Tooltip x={x(data.configs[hover].latency_ms_p50)} y={y(data.configs[hover]['mrr@5'])}>
          <p className="font-medium">{CONFIG_META[hover].short}</p>
          <p className="mt-0.5 font-mono text-muted-foreground">
            MRR@5 {fmt2(data.configs[hover]['mrr@5'])} · {fmtMs(data.configs[hover].latency_ms_p50)}
          </p>
        </Tooltip>
      )}
    </div>
  )

  const table = (
    <DataTable
      head={['Configuration', 'MRR@5', 'Latency p50']}
      rows={keys.map((k) => [CONFIG_META[k].short, fmt2(data.configs[k]['mrr@5']), fmtMs(data.configs[k].latency_ms_p50)])}
    />
  )

  const hyb = data.configs.hybrid
  const rr = data.configs.hybrid_rerank
  return (
    <ChartCard
      eyebrow="Trade-off"
      title="Quality versus speed"
      takeaway={
        hyb && rr
          ? `The reranker buys +${fmt2(rr['mrr@5'] - hyb['mrr@5'])} MRR for about ${fmtMs(rr.latency_ms_p50 - hyb.latency_ms_p50)} more per query on a laptop CPU. Reranking on the HyDE draft pays the most and gets less.`
          : 'Higher and further left is better.'
      }
      chart={chart}
      table={table}
    />
  )
}
