'use client'

import { useEffect, useRef, useState } from 'react'
import { getLiveEval } from '@/lib/api'
import { useFeature } from '@/lib/features'
import type { LiveEvalDay, LiveEvalReport } from '@/lib/types'
import { ChartCard, DataTable, Tooltip } from './chart-card'

const pct = (v: number | null | undefined) => (v === null || v === undefined ? '–' : `${Math.round(v * 100)}%`)

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="bg-card px-4 py-3.5">
      <p className="label-mono">{label}</p>
      <p className="mt-1.5 text-2xl font-semibold tracking-[-0.02em]">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </div>
  )
}

/** Groundedness per judged day: one 2px line on a 0-100% axis, a marker per day, a tooltip on hover. */
function Trend({ points }: { points: LiveEvalDay[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const W = 640
  const H = 140
  const PAD = { l: 34, r: 10, t: 10, b: 4 }
  const days = points.filter((p) => p.groundedness !== null)
  if (!days.length) return <p className="text-sm text-muted-foreground">No judged days yet.</p>
  const x = (i: number) => PAD.l + (days.length === 1 ? (W - PAD.l - PAD.r) / 2 : (i / (days.length - 1)) * (W - PAD.l - PAD.r))
  const y = (v: number) => PAD.t + (1 - v) * (H - PAD.t - PAD.b)
  const line = days.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.groundedness!).toFixed(1)}`).join(' ')
  const h = hover !== null ? days[hover] : null
  return (
    <div ref={box} className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-[140px] w-full overflow-visible" role="img" aria-label="Groundedness of judged answers per day">
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={PAD.l - 6} y={y(t) + 3} textAnchor="end" className="fill-muted-foreground font-mono text-[10px]">
              {t * 100}%
            </text>
          </g>
        ))}
        <path d={line} fill="none" stroke="var(--viz-pos)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {days.map((d, i) => (
          <g key={d.day}>
            <circle cx={x(i)} cy={y(d.groundedness!)} r={hover === i ? 5 : 4} fill="var(--viz-pos)" stroke="var(--card)" strokeWidth={2} />
            {/* hit target wider than the marker */}
            <rect
              x={x(i) - 14}
              y={0}
              width={28}
              height={H}
              fill="transparent"
              tabIndex={0}
              aria-label={`${d.day}: groundedness ${pct(d.groundedness)} over ${d.answers} answers`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
            />
          </g>
        ))}
      </svg>
      <div className="mt-1.5 flex justify-between pl-[34px] font-mono text-[10px] text-muted-foreground">
        <span>{days[0].day}</span>
        <span>{days[days.length - 1].day}</span>
      </div>
      {h && hover !== null && (
        <Tooltip x={(x(hover) / W) * (box.current?.clientWidth ?? W)} y={y(h.groundedness!)}>
          <p className="font-medium">{h.day}</p>
          <p className="mt-0.5 text-muted-foreground">
            Groundedness {pct(h.groundedness)} · citations right {pct(h.citation_accuracy)}
          </p>
          <p className="text-muted-foreground">
            {h.answers} answer{h.answers === 1 ? '' : 's'} judged{h.judges.length ? ` by ${h.judges.join(', ')}` : ''}
          </p>
        </Tooltip>
      )}
    </div>
  )
}

/** R4: how grounded real answers are, judged nightly on the server. Numbers only: no question or answer text. */
export function LiveEval() {
  const enabled = useFeature('live_eval')
  const [r, setR] = useState<LiveEvalReport | null>(null)

  useEffect(() => {
    if (!enabled) return
    getLiveEval(30).then(setR).catch(() => setR(null))
  }, [enabled])

  if (!enabled || !r) return null

  const takeaway = r.answers
    ? `Over the last ${r.days} days, ${pct(r.groundedness)} of what ${r.answers} sampled answers claimed was backed by the passages they cited. Up to ${r.sample_per_day} answers a day are judged by an independent model; only these numbers are kept.`
    : `Each night up to ${r.sample_per_day} of the previous day's answers are judged for groundedness by an independent model. Nothing has been judged yet; the first scores appear after a night with answers.`
  const latest = [...r.by_day].reverse().find((d) => d.groundedness !== null)

  return (
    <ChartCard
      eyebrow="In production"
      title="Are real answers backed by their sources?"
      takeaway={takeaway}
      chart={
        <div className="space-y-6">
          <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4">
            <Tile label="Groundedness" value={pct(r.groundedness)} note={`last ${r.days} days`} />
            <Tile label="Citations right" value={pct(r.citation_accuracy)} note="cited passage supports the claim" />
            <Tile label="Answers judged" value={String(r.answers)} note={`up to ${r.sample_per_day} a day`} />
            <Tile label="Latest night" value={pct(latest?.groundedness)} note={latest ? latest.day : 'not yet'} />
          </div>
          {r.answers > 0 && (
            <div>
              <p className="mb-3 text-xs font-medium text-muted-foreground">Groundedness per day</p>
              <Trend points={r.by_day} />
            </div>
          )}
        </div>
      }
      table={
        <DataTable
          head={['Day', 'Answers', 'Groundedness', 'Citations right', 'Cited', 'Declined']}
          rows={
            r.by_day.length
              ? r.by_day.map((d) => [d.day, d.answers, pct(d.groundedness), pct(d.citation_accuracy), pct(d.citation_coverage), pct(d.abstained)])
              : [['–', 0, '–', '–', '–', '–']]
          }
        />
      }
    />
  )
}
