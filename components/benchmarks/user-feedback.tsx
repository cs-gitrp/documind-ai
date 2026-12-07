'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { MessageSquareWarning, ThumbsDown } from 'lucide-react'
import { getQuality } from '@/lib/api'
import { useFeature } from '@/lib/features'
import type { FeedbackReason, QualityReport } from '@/lib/types'
import { ChartCard, DataTable, Tooltip } from './chart-card'

const REASON_LABEL: Record<FeedbackReason | 'unspecified', string> = {
  wrong: 'Wrong',
  not_cited: 'Not backed by a source',
  incomplete: 'Incomplete',
  other: 'Something else',
  unspecified: 'No reason given',
}

const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`)
const rate = (r: { up: number; down: number } | undefined) => (r && r.up + r.down ? r.up / (r.up + r.down) : null)

function Legend() {
  return (
    <div className="flex items-center gap-4 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-[3px] bg-[var(--viz-pos)]" /> Helpful
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-[3px] bg-[var(--viz-neg)]" /> Not helpful
      </span>
    </div>
  )
}

/** Ratings per day: helpful at the base, not helpful stacked on top, 2px surface gap between them. */
function DailyBars({ daily: sparse, days }: { daily: QualityReport['daily']; days: number }) {
  const [hover, setHover] = useState<{ i: number; x: number; y: number } | null>(null)
  // Every day of the window, empty ones included, so the axis shows real time (UTC days, like the API).
  const byDay = new Map(sparse.map((d) => [d.day, d]))
  const daily = Array.from({ length: days }, (_, k) => {
    const day = new Date(Date.now() - (days - 1 - k) * 86_400_000).toISOString().slice(0, 10)
    return byDay.get(day) ?? { day, up: 0, down: 0 }
  })
  const max = Math.max(1, ...daily.map((d) => d.up + d.down))
  const H = 120
  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <div className="relative flex h-[120px] items-end gap-[2px] border-b border-foreground/35">
        {[0.5, 1].map((t) => (
          <span key={t} className="pointer-events-none absolute inset-x-0 h-px bg-[var(--viz-grid)]" style={{ bottom: t * H }} />
        ))}
        {daily.map((d, i) => {
          const up = (d.up / max) * H
          const down = (d.down / max) * H
          return (
            <button
              key={d.day}
              className="group relative flex h-full min-w-[3px] flex-1 flex-col justify-end outline-none"
              onMouseMove={(e) => {
                const box = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect()
                setHover({ i, x: e.clientX - box.left, y: H - up - down })
              }}
              onFocus={() => setHover({ i, x: 0, y: 0 })}
              aria-label={`${d.day}: ${d.up} helpful, ${d.down} not helpful`}
            >
              {d.down > 0 && (
                <span className="w-full rounded-t-[4px] bg-[var(--viz-neg)] group-hover:opacity-85" style={{ height: down, marginBottom: d.up > 0 ? 2 : 0 }} />
              )}
              {d.up > 0 && (
                <span className={`w-full bg-[var(--viz-pos)] group-hover:opacity-85 ${d.down > 0 ? '' : 'rounded-t-[4px]'}`} style={{ height: up }} />
              )}
            </button>
          )
        })}
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[10px] text-muted-foreground">
        <span>{daily[0]?.day}</span>
        <span>{daily[daily.length - 1]?.day}</span>
      </div>
      {hover && daily[hover.i] && (
        <Tooltip x={hover.x} y={hover.y}>
          <p className="font-medium">{daily[hover.i].day}</p>
          <p className="mt-0.5 text-muted-foreground">
            {daily[hover.i].up} helpful · {daily[hover.i].down} not helpful
          </p>
        </Tooltip>
      )}
    </div>
  )
}

function ReasonBars({ reasons }: { reasons: QualityReport['reasons'] }) {
  const entries = (Object.entries(reasons) as [FeedbackReason | 'unspecified', number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
  const max = Math.max(1, ...entries.map(([, n]) => n))
  if (!entries.length) return <p className="text-sm text-muted-foreground">No “not helpful” ratings yet.</p>
  return (
    <ul className="space-y-2">
      {entries.map(([k, n]) => (
        <li key={k} className="grid grid-cols-[9.5rem_1fr_2rem] items-center gap-3 text-sm" title={`${REASON_LABEL[k]}: ${n}`}>
          <span className="truncate text-muted-foreground">{REASON_LABEL[k]}</span>
          <span className="h-2 overflow-hidden rounded-full bg-[var(--viz-grid)]">
            <span className="block h-full rounded-full bg-[var(--viz-neg)]" style={{ width: `${(n / max) * 100}%` }} />
          </span>
          <span className="text-right font-mono text-[12px] tabular-nums">{n}</span>
        </li>
      ))}
    </ul>
  )
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="bg-card px-4 py-3.5">
      <p className="label-mono">{label}</p>
      <p className="mt-1.5 text-2xl font-semibold tracking-[-0.02em]">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </div>
  )
}

/** R1: what people say about real answers in the live app (aggregates only, no user text). */
export function UserFeedback() {
  const enabled = useFeature('feedback')
  const [q, setQ] = useState<QualityReport | null>(null)

  useEffect(() => {
    if (!enabled) return
    getQuality(30).then(setQ).catch(() => setQ(null))
  }, [enabled])

  if (!enabled || !q) return null

  const takeaway = q.total
    ? `${pct(q.satisfaction)} of ${q.total} rated answer${q.total === 1 ? '' : 's'} in the last ${q.days} days were marked helpful. Benchmarks say how good the pipeline is on fixed questions; this says how it does on real ones.`
    : 'No ratings yet. Rate any answer with the thumbs under it; ratings show up here as totals only, never their text.'

  return (
    <ChartCard
      eyebrow="In production"
      title="What people say about real answers"
      takeaway={takeaway}
      controls={<Legend />}
      chart={
        <div className="space-y-6">
          <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4">
            <Tile label="Helpful" value={pct(q.satisfaction)} note={`${q.up} up · ${q.down} down`} />
            <Tile label="Ratings" value={String(q.total)} note={`last ${q.days} days`} />
            <Tile label="RAG answers" value={pct(rate(q.by_mode.rag))} note="marked helpful" />
            <Tile label="Agent answers" value={pct(rate(q.by_mode.agent))} note="marked helpful" />
          </div>
          {q.total > 0 && (
            <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
              <div>
                <p className="mb-3 text-xs font-medium text-muted-foreground">Ratings per day</p>
                <DailyBars daily={q.daily} days={q.days} />
              </div>
              <div>
                <p className="mb-3 text-xs font-medium text-muted-foreground">Why answers were marked not helpful</p>
                <ReasonBars reasons={q.reasons} />
              </div>
            </div>
          )}
          {q.my_thumbs_down.length > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <MessageSquareWarning className="size-3.5" /> Your “not helpful” answers (only you see these)
              </p>
              <ul className="divide-y divide-border rounded-lg border border-border">
                {q.my_thumbs_down.map((m) => (
                  <li key={m.message_id}>
                    <Link href={`/chat?session=${m.session_id}`} className="flex items-start gap-3 px-3 py-2.5 text-sm hover:bg-surface">
                      <ThumbsDown className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{m.question || 'Question'}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {m.reason ? REASON_LABEL[m.reason] : 'No reason given'}
                          {m.comment ? ` · “${m.comment}”` : ''}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] uppercase text-muted-foreground">{m.mode ?? ''}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      }
      table={
        <DataTable
          head={['Day', 'Helpful', 'Not helpful']}
          rows={q.daily.length ? q.daily.map((d) => [d.day, d.up, d.down]) : [['–', 0, 0]]}
        />
      }
    />
  )
}
