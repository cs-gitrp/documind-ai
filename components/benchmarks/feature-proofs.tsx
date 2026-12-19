'use client'

import './feature-proofs.css'
import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ChartCard, DataTable } from './chart-card'
import { getFeatureEvals, type FeatureEvalReport, type FeatureEvalRow } from '@/lib/benchmark'

const REPORT = 'https://github.com/cs-gitrp/documind-backend/blob/eval-queue-state/REPORT.md'

/** Product order, and what each feature does in a line. */
const FEATURES: [string, string][] = [
  ['Action list', 'Every task, owner and due date in a document'],
  ['Templates', 'A template filled from the document, or left empty'],
  ['Contradiction finder', 'Where a document disagrees with itself'],
  ['Diagrams', 'An answer drawn as boxes and arrows'],
  ['Generated pages', 'Explainers and reports, every fact checked'],
  ['Concept maps', 'A document’s ideas and how they connect'],
  ['Study mode', 'Quizzes and flashcards from the document'],
  ['Notebook report', 'A report written from the passages you pinned'],
  ['Compare', 'Two documents lined up, quoting both'],
]
const WHAT = new Map(FEATURES)
const ORDER = FEATURES.map(([f]) => f)

type Scored = FeatureEvalRow & { k: number; n: number; lo: number; hi: number }
const scored = (r: FeatureEvalRow): r is Scored => r.k != null && r.n != null && r.lo != null && r.hi != null
const rate = (r: Scored) => r.k / r.n
const pct = (v: number) => `${Math.round(v * 100)}%`
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const day = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

/** One measure: its words, a thin bar with the 95% interval shaded behind it, the share and the count. */
function Bar({ r, label }: { r: Scored; label: string }) {
  return (
    <div title={`${r.measure}: ${r.k} of ${r.n}; 95% interval ${pct(r.lo)} to ${pct(r.hi)}`}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 text-[12.5px] leading-snug">{label}</p>
        <p className="shrink-0 font-mono text-[12px] tabular-nums">
          {pct(rate(r))}
          <span className="ml-1.5 text-[10px] text-muted-foreground">
            {r.k}/{r.n}
          </span>
        </p>
      </div>
      <div
        className="relative mt-1.5 h-1.5 rounded-full bg-border/70"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={r.n}
        aria-valuenow={r.k}
        aria-valuetext={`${r.k} of ${r.n}, ${pct(rate(r))}`}
      >
        <span
          className="absolute inset-y-[-3px] rounded-full bg-[var(--viz-emph)]/15"
          style={{ left: pct(r.lo), width: `${Math.max(0.5, (r.hi - r.lo) * 100)}%` }}
          aria-hidden="true"
        />
        <span className="fe-fill absolute inset-y-0 left-0 rounded-full bg-[var(--viz-emph)]" style={{ width: `${Math.max(1, rate(r) * 100)}%` }} />
      </div>
    </div>
  )
}

/** One feature, as the page's tiles are: its name, the number that matters most, then each measure as a bar. */
function FeatureCard({ name, rows, wide }: { name: string; rows: FeatureEvalRow[]; wide?: boolean }) {
  const bars = rows.filter(scored)
  const counts = rows.filter((r) => !scored(r))
  const variants = [...new Set(bars.map((r) => r.variant))]
  // the headline: what the outputs got right overall (backed statements; for Compare, rows that are real differences)
  const lead = bars.filter((r) => /backed|real differences/.test(r.measure))
  const pool = lead.length ? lead : bars
  const k = pool.reduce((a, r) => a + r.k, 0)
  const n = pool.reduce((a, r) => a + r.n, 0)
  const leadLabel = lead.length ? (/real differences/.test(lead[0].measure) ? 'rows that are real differences' : lead.length > 1 ? 'of what it wrote, backed by the document' : lead[0].measure) : pool[0]?.measure
  const latest = rows.reduce((a, r) => (r.date > a.date ? r : a), rows[0])
  const block = (v: string | null) => (
    <div key={v ?? 'plain'} className="space-y-3">
      {v && <p className="label-mono !text-[10px]">{v}</p>}
      {bars
        .filter((r) => r.variant === v)
        .map((r) => (
          <Bar key={r.measure + r.variant} r={r} label={sentence(r.measure)} />
        ))}
    </div>
  )
  return (
    <article className={cn('fe-card rounded-xl border border-border bg-card p-5', wide && 'fe-wide')} aria-label={`${name}: measured results`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="label-mono">{name}</p>
          <p className="mt-1 text-xs text-muted-foreground">{WHAT.get(name) ?? 'Measured on the eval queue'}</p>
        </div>
        {n > 0 && (
          <div className="shrink-0 text-right">
            <p className="text-2xl font-semibold tracking-[-0.02em] tabular-nums">{pct(k / n)}</p>
            <p className="text-[11px] text-muted-foreground">
              {k} of {n}
            </p>
          </div>
        )}
      </div>
      {n > 0 && <p className="mt-0.5 text-right text-[11px] text-muted-foreground">{leadLabel}</p>}
      <div className={cn('mt-5', wide ? 'grid gap-x-8 gap-y-5 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-5')}>{variants.map(block)}</div>
      {counts.length > 0 && (
        <p className="mt-4 border-t border-border pt-3 text-[11.5px] leading-relaxed text-muted-foreground">
          {sentence(counts[0].measure)}:{' '}
          {counts.map((r, i) => (
            <span key={r.variant ?? 'plain'}>
              {i > 0 && '; '}
              {r.count} in {r.of} {r.unit}
              {r.variant ? ` (${r.variant})` : ''}
            </span>
          ))}
          .
        </p>
      )}
      <p className="fe-stamp font-mono text-[10px] uppercase tracking-[0.04em] text-muted-foreground">
        Checked {day(latest.date)} · {latest.code}
      </p>
    </article>
  )
}

/**
 * Everything DocuMind makes, from the eval queue's latest run, read live: one card per feature, each measure a bar
 * with its 95% interval, and every number a press away as a table.
 */
export function FeatureProofs() {
  const [report, setReport] = useState<FeatureEvalReport | null>(null)
  const [failed, setFailed] = useState(false)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let on = true
    setFailed(false)
    getFeatureEvals()
      .then((r) => on && setReport(r))
      .catch(() => on && setFailed(true))
    return () => {
      on = false
    }
  }, [nonce])

  if (failed && !report) {
    return (
      <div className="flex flex-wrap items-center gap-4 py-16 text-[15px] text-muted-foreground">
        The feature results didn’t load.
        <button type="button" onClick={() => setNonce((n) => n + 1)} className="inline-flex items-center gap-1.5 font-medium text-foreground underline-offset-4 hover:underline">
          <RotateCcw className="size-3.5" />
          Try again
        </button>
      </div>
    )
  }
  if (!report) return <div className="h-[28rem]" aria-busy="true" aria-label="Loading the feature results" />

  const rank = (f: string) => (ORDER.includes(f) ? ORDER.indexOf(f) : ORDER.length)
  const rows = [...report.rows].sort((a, b) => rank(a.feature) - rank(b.feature))
  const byFeature = new Map<string, FeatureEvalRow[]>()
  for (const r of rows) byFeature.set(r.feature, [...(byFeature.get(r.feature) ?? []), r])
  const names = [...byFeature.keys()]
  const wide = names.filter((f) => new Set(byFeature.get(f)!.map((r) => r.variant)).size > 2)
  const narrow = names.filter((f) => !wide.includes(f))

  // the takeaway is written from the numbers, so it can't drift from them
  const all = rows.filter(scored)
  const backed = all.filter((r) => /backed/.test(r.measure))
  const real = all.filter((r) => /real differences/.test(r.measure))
  const sum = (rs: Scored[], f: (r: Scored) => number) => rs.reduce((a, r) => a + f(r), 0)
  const seeking = all.filter((r) => !/backed|real differences|^built$/.test(r.measure))
  const weakest = [...seeking].sort((a, b) => rate(a) - rate(b))[0]
  const dates = [...new Set(rows.map((r) => r.date))].sort()

  const table = (
    <DataTable
      head={['Feature', 'Measured', 'Result', '95% interval', 'Checked', 'Code']}
      rows={rows.map((r) => [
        r.variant ? `${r.feature} (${r.variant})` : r.feature,
        sentence(r.measure),
        scored(r) ? `${r.k} of ${r.n} (${pct(rate(r))})` : `${r.count} in ${r.of} ${r.unit}`,
        scored(r) ? `${pct(r.lo)} to ${pct(r.hi)}` : '–',
        day(r.date),
        r.code,
      ])}
    />
  )

  return (
    <ChartCard
      eyebrow="Feature evals"
      title="Is what it makes backed by the document?"
      takeaway={
        <>
          Across {names.length} features, <strong className="text-foreground">{pct(sum(backed, (r) => r.k) / sum(backed, (r) => r.n))}</strong> of{' '}
          {sum(backed, (r) => r.n)} statements were backed by the passage they cite
          {real.length > 0 && <>, and comparing documents invented {sum(real, (r) => r.n - r.k) === 0 ? 'no' : sum(real, (r) => r.n - r.k)} differences in {sum(real, (r) => r.n)} rows</>}
          .
          {weakest && rate(weakest) < 0.9 && (
            <>
              {' '}
              The weak spot is the {weakest.feature.toLowerCase()}: {weakest.measure}, {pct(rate(weakest))}{weakest.variant ? ` on ${weakest.variant}` : ''}.
            </>
          )}
        </>
      }
      chart={
        <div>
          <div className="fe-grid">
            {narrow.map((f) => (
              <FeatureCard key={f} name={f} rows={byFeature.get(f)!} />
            ))}
          </div>
          {wide.map((f) => (
            <div key={f} className="mt-4">
              <FeatureCard name={f} rows={byFeature.get(f)!} wide />
            </div>
          ))}
          <p className="pt-5 text-xs leading-relaxed text-muted-foreground">
            Bar: the share that held up. Shaded band: 95% interval. Statements judged by {report.judge}, a model that wrote none of the
            outputs (“partly backed” counts as backed). Eval queue runs of {day(dates[0])} to {day(dates[dates.length - 1])},{' '}
            {report.source === 'live' ? (
              <>
                read live from its{' '}
                <a href={REPORT} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">
                  report
                </a>
              </>
            ) : (
              'from the copy saved with this release (the queue couldn’t be reached)'
            )}
            .
          </p>
        </div>
      }
      table={table}
    />
  )
}
