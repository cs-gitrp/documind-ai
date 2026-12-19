'use client'

import './feature-proofs.css'
import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { ChartCard, DataTable } from './chart-card'
import { getFeatureEvals, type FeatureEvalReport, type FeatureEvalRow } from '@/lib/benchmark'

const REPORT = 'https://github.com/cs-gitrp/documind-backend/blob/eval-queue-state/REPORT.md'

/** Product order */
const ORDER = ['Action list', 'Templates', 'Contradiction finder', 'Diagrams', 'Generated pages', 'Concept maps', 'Study mode', 'Notebook report', 'Compare']

type Scored = FeatureEvalRow & { k: number; n: number; lo: number; hi: number }
const scored = (r: FeatureEvalRow): r is Scored => r.k != null && r.n != null && r.lo != null && r.hi != null
const rate = (r: Scored) => r.k / r.n
const pct = (v: number) => `${Math.round(v * 100)}%`
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const day = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}
const byProduct = (a: FeatureEvalRow, b: FeatureEvalRow) => {
  const r = (f: string) => (ORDER.includes(f) ? ORDER.indexOf(f) : ORDER.length)
  return r(a.feature) - r(b.feature)
}
/** stroke lengths that read like words on a line */
const STROKE = [0.92, 0.66, 0.8, 0.55, 0.88, 0.72, 0.6, 0.95, 0.7, 0.84]

/**
 * One measure as a line of words: n checked items, the first k highlighted where they held up, the 95% interval
 * shaded behind on the same 0-100 scale. A bar you can count.
 */
function WordBar({ r, label, hint, note }: { r: Scored; label: string; hint: string; note?: string }) {
  const seed = [...(r.feature + r.measure)].reduce((a, c) => a + c.charCodeAt(0), 0)
  return (
    <div
      className="grid grid-cols-1 gap-x-5 gap-y-1.5 sm:grid-cols-[minmax(170px,230px)_1fr_5.5rem] sm:items-center"
      title={`${r.feature}${r.variant ? ` (${r.variant})` : ''}: ${r.measure}, ${r.k} of ${r.n}; 95% interval ${pct(r.lo)} to ${pct(r.hi)}; checked ${day(r.date)}, code ${r.code}`}
    >
      <div className="min-w-0">
        <p className="text-[13px] font-medium">{label}</p>
        <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p>
      </div>
      <div
        className="wordbar"
        role="meter"
        aria-label={`${label}: ${hint}`}
        aria-valuemin={0}
        aria-valuemax={r.n}
        aria-valuenow={r.k}
        aria-valuetext={`${r.k} of ${r.n}, ${pct(rate(r))}`}
      >
        <span className="wordbar-range" style={{ left: pct(r.lo), width: `${(r.hi - r.lo) * 100}%` }} aria-hidden="true" />
        <span className={r.n > 60 ? 'wordbar-words dense' : 'wordbar-words'} aria-hidden="true">
          {Array.from({ length: r.n }, (_, j) => (
            <i
              key={j}
              data-on={j < r.k ? '' : undefined}
              style={{ ['--s' as string]: STROKE[(j * 3 + seed) % STROKE.length], ['--d' as string]: `${Math.round((j / r.n) * 700)}ms` }}
            />
          ))}
        </span>
      </div>
      <p className="text-right font-mono text-sm tabular-nums">
        {pct(rate(r))}
        <span className="block text-[10px] text-muted-foreground">
          {r.k} of {r.n}
          {note ? ` · ${note}` : ''}
        </span>
      </p>
    </div>
  )
}

function Legend({ report, rows }: { report: FeatureEvalReport; rows: FeatureEvalRow[] }) {
  const dates = [...new Set(rows.map((r) => r.date))].sort()
  const span = dates.length > 1 ? `${day(dates[0])} to ${day(dates[dates.length - 1])}` : day(dates[0])
  return (
    <p className="pt-1 text-xs leading-relaxed text-muted-foreground">
      Each mark is one checked item; highlighted, it held up. Shaded: 95% interval. Statements judged by {report.judge}, a model
      that wrote none of the outputs (“partly backed” counts as backed). Eval queue runs of {span},{' '}
      {report.source === 'live' ? (
        <>
          read live from its{' '}
          <a href={REPORT} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">
            report
          </a>
        </>
      ) : (
        <>from the copy saved with this release (the queue couldn’t be reached)</>
      )}
      .
    </p>
  )
}

function Table({ rows }: { rows: FeatureEvalRow[] }) {
  return (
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
}

/**
 * Everything DocuMind makes, from the eval queue's latest run (read live): three figures, each a question, in the
 * page's own grammar. Statements backed; things found; differences between two documents.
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

  const all = [...report.rows].sort(byProduct)
  const compare = all.filter((r) => r.feature === 'Compare')
  const rest = all.filter((r) => r.feature !== 'Compare')
  const backed = rest.filter((r): r is Scored => scored(r) && /backed/.test(r.measure))
  const found = rest.filter((r): r is Scored => scored(r) && !/backed/.test(r.measure))
  const unplanted = rest.filter((r) => !scored(r))

  // the takeaways are written from the numbers, so they can't drift from them
  const sum = (rs: Scored[], f: (r: Scored) => number) => rs.reduce((a, r) => a + f(r), 0)
  const backedK = sum(backed, (r) => r.k)
  const backedN = sum(backed, (r) => r.n)
  const weakestBacked = [...backed].sort((a, b) => rate(a) - rate(b))[0]
  // "built" is how often one is made at all (a diagram whose boxes can't all be backed is dropped, not drawn): not a finding rate
  const seeking = found.filter((r) => r.measure !== 'built')
  const built = found.filter((r) => r.measure === 'built' && rate(r) < 1)
  const weakestFound = [...seeking].sort((a, b) => rate(a) - rate(b))[0]
  const strongFound = seeking.filter((r) => rate(r) >= 0.9).length
  const cmpFound = compare.filter((r): r is Scored => scored(r) && /found/.test(r.measure))
  const cmpReal = compare.filter((r): r is Scored => scored(r) && /real differences/.test(r.measure))
  const invented = sum(cmpReal, (r) => r.n - r.k)
  const weakestCmp = [...cmpFound].sort((a, b) => rate(a) - rate(b))[0]
  const hintOf = (r: FeatureEvalRow) => sentence(r.measure) + (r.variant ? ` · ${r.variant}` : '')

  return (
    <div className="mt-2">
      {backed.length > 0 && (
        <ChartCard
          eyebrow="Statements backed"
          title="Is what it makes backed by the document?"
          takeaway={
            <>
              Of <strong className="text-foreground">{backedN}</strong> statements across everything it writes, {backedK} were backed by the passage they cite (
              {pct(backedK / backedN)}).
              {weakestBacked && rate(weakestBacked) < 1 && (
                <>
                  {' '}
                  The lowest is {weakestBacked.feature.toLowerCase()}, at {pct(rate(weakestBacked))}: {weakestBacked.n - weakestBacked.k} of {weakestBacked.n} went
                  further than the document.
                </>
              )}
            </>
          }
          chart={
            <div className="space-y-4">
              {backed.map((r) => (
                <WordBar key={r.feature + r.measure + r.variant} r={r} label={r.feature} hint={hintOf(r)} />
              ))}
              <Legend report={report} rows={backed} />
            </div>
          }
          table={<Table rows={backed} />}
        />
      )}

      {found.length > 0 && (
        <ChartCard
          eyebrow="Things found"
          title="Does it find what’s there?"
          takeaway={
            <>
              {strongFound} of {seeking.length} find 90% or more of what was planted or expected.
              {weakestFound && rate(weakestFound) < 0.9 && (
                <>
                  {' '}
                  The weak spot is the {weakestFound.feature.toLowerCase()}, at {pct(rate(weakestFound))}
                  {weakestFound.variant ? ` on ${weakestFound.variant}` : ''}.
                </>
              )}
              {built.map((r) => (
                <span key={r.feature}>
                  {' '}
                  {r.feature} were made for {r.k} of {r.n} requests: one that can’t be backed in full is dropped, not shown.
                </span>
              ))}
            </>
          }
          chart={
            <div className="space-y-4">
              {found.map((r) => (
                <WordBar key={r.feature + r.measure + r.variant} r={r} label={r.feature} hint={hintOf(r)} />
              ))}
              {unplanted.length > 0 && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Contradictions it reported that nobody planted (false alarms, or real ones in the source):{' '}
                  {unplanted.map((r, i) => (
                    <span key={r.variant ?? 'plain'}>
                      {i > 0 && ', '}
                      {r.count} in {r.of} {r.unit}
                      {r.variant ? ` (${r.variant})` : ''}
                    </span>
                  ))}
                  .
                </p>
              )}
              <Legend report={report} rows={found} />
            </div>
          }
          table={<Table rows={[...found, ...unplanted]} />}
        />
      )}

      {cmpFound.length > 0 && (
        <ChartCard
          eyebrow="Two documents"
          title="Does comparing two documents find every difference?"
          takeaway={
            <>
              {invented === 0 ? (
                <>
                  It never invented a difference: <strong className="text-foreground">0</strong> of {sum(cmpReal, (r) => r.n)} rows, in every set.
                </>
              ) : (
                <>
                  {invented} of {sum(cmpReal, (r) => r.n)} rows were not real differences.
                </>
              )}
              {weakestCmp && rate(weakestCmp) < 1 && (
                <>
                  {' '}
                  Long files are where it misses some: {weakestCmp.k} of {weakestCmp.n} on {weakestCmp.variant}.
                </>
              )}
            </>
          }
          chart={
            <div className="space-y-4">
              {cmpFound.map((r) => {
                const real = cmpReal.find((x) => x.variant === r.variant)
                return (
                  <WordBar
                    key={r.variant ?? 'plain'}
                    r={r}
                    label={sentence(r.variant ?? 'Compare')}
                    hint="Differences found"
                    note={real ? `${real.n - real.k} invented` : undefined}
                  />
                )
              })}
              <Legend report={report} rows={compare} />
            </div>
          }
          table={<Table rows={compare} />}
        />
      )}
    </div>
  )
}
