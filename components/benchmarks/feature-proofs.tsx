'use client'

import './feature-proofs.css'
import { useEffect, useState } from 'react'
import { ArrowUpRight, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useReveal } from '@/lib/motion'
import { Blank } from '@/components/shared/page'
import { DataTable } from './chart-card'
import { getFeatureEvals, type FeatureEvalReport, type FeatureEvalRow } from '@/lib/benchmark'

const REPORT = 'https://github.com/cs-gitrp/documind-backend/blob/eval-queue-state/REPORT.md'

/** What each feature does, in a line; and whether it works on one document or across several. */
const FEATURES: Record<string, { what: string; across?: boolean }> = {
  'Action list': { what: 'Pulls every task, owner and due date out of a document.' },
  Templates: { what: 'Fills a template from the document, and leaves a section empty when the document doesn’t say.' },
  'Contradiction finder': { what: 'Finds the places where a document disagrees with itself.' },
  Diagrams: { what: 'Draws an answer as boxes and arrows, each one citing its passage.' },
  'Generated pages': { what: 'Writes an explainer, report or study sheet where every fact is checked.' },
  'Concept maps': { what: 'Maps a document’s ideas and how they connect.' },
  'Study mode': { what: 'Quizzes and flashcards made from the document.' },
  Compare: { what: 'Lines up two documents and lists what differs, quoting both.', across: true },
  'Notebook report': { what: 'Writes a report from the passages you pinned.', across: true },
}

const pct = (v: number) => `${Math.round(v * 100)}%`
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const day = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}
/** word widths that read like a line of text, different on every sheet */
const WIDTHS = [26, 40, 18, 32, 48, 22, 36, 28, 54, 20, 30, 44, 24, 38]
const width = (seed: number, j: number) => WIDTHS[(j * 5 + seed * 3) % WIDTHS.length]
const seedOf = (s: string) => [...s].reduce((a, c) => a + c.charCodeAt(0), 0)

/** n checked items as words on a line; the first k carry the highlighter. */
function Words({ k, n, seed }: { k: number; n: number; seed: number }) {
  return (
    <div className={cn('proof-words', n > 60 && 'dense')} aria-hidden="true">
      {Array.from({ length: n }, (_, j) => (
        <i
          key={j}
          data-on={j < k ? '' : undefined}
          style={{ ['--w' as string]: `${n > 60 ? width(seed, j) * 0.72 : width(seed, j)}px`, ['--d' as string]: `${Math.round((j / n) * 620)}ms` }}
        />
      ))}
    </div>
  )
}

/** The 95% range as an editor's bracket on a 0-100 rule, with the measured share as a dot. */
function Range({ k, n, lo, hi }: { k: number; n: number; lo: number; hi: number }) {
  const p = k / n
  return (
    <>
      <div className="proof-range" aria-hidden="true">
        <s style={{ left: `${lo * 100}%`, width: `${(hi - lo) * 100}%`, ['--p' as string]: `${((p - lo) / Math.max(0.0001, hi - lo)) * 100}%` }} />
        <u style={{ left: `${p * 100}%` }} />
      </div>
      <p className="proof-range-label">
        <span>0</span>
        <span>
          95% range {Math.round(lo * 100)}–{Math.round(hi * 100)}%
        </span>
        <span>100</span>
      </p>
    </>
  )
}

function Measure({ r, seed }: { r: FeatureEvalRow; seed: number }) {
  if (r.k == null || r.n == null || r.lo == null || r.hi == null) {
    return (
      <p className="proof-note">
        {sentence(r.measure)}: {r.count} in {r.of} {r.unit}.
      </p>
    )
  }
  return (
    <div className="proof-measure">
      <div className="proof-head">
        <p className="proof-name">{sentence(r.measure)}</p>
        <p className="proof-score">
          <b>{pct(r.k / r.n)}</b>
          {r.k} of {r.n}
        </p>
      </div>
      <Words k={r.k} n={r.n} seed={seed} />
      <Range k={r.k} n={r.n} lo={r.lo} hi={r.hi} />
    </div>
  )
}

/** One feature: its measures grouped by variant (the plain run first), then who wrote the outputs and when. */
function Sheet({ name, rows, i, wide }: { name: string; rows: FeatureEvalRow[]; i: number; wide?: boolean }) {
  const reveal = useReveal<HTMLElement>()
  const variants = [...new Set(rows.map((r) => r.variant))].sort((a, b) => (a === null ? -1 : b === null ? 1 : 0))
  const latest = rows.reduce((a, r) => (r.date > a.date ? r : a), rows[0])
  const dates = [...new Set(rows.map((r) => r.date))].sort()
  const models = [...new Set(rows.flatMap((r) => r.models))].sort()
  const seed = seedOf(name)
  const blocks = variants.map((v) => (
    <div key={v ?? 'plain'}>
      {v && <p className="proof-variant">{v}</p>}
      {rows
        .filter((r) => r.variant === v)
        .sort((a, b) => Number('count' in a) - Number('count' in b))
        .map((r) => (
          <Measure key={r.measure + r.variant} r={r} seed={seed + r.measure.length} />
        ))}
    </div>
  ))
  return (
    <article
      ref={reveal}
      data-proof=""
      tabIndex={0}
      aria-label={`${name}: measured results`}
      className="proof"
      style={{ ['--tilt' as string]: `${((seed % 5) - 2) * 0.35}deg`, ['--i' as string]: i % 3 }}
    >
      <h3>{name}</h3>
      <p className="proof-what">{FEATURES[name]?.what ?? 'Checked on the eval queue’s latest run.'}</p>
      {wide ? <div className="proof-wide-grid">{blocks}</div> : blocks}
      <div className="proof-foot">
        <p>
          {models.length ? <>Outputs written by {models.join(', ')}. </> : null}
          {dates.length > 1 ? <>Runs from {day(dates[0])} to {day(dates[dates.length - 1])}.</> : null}
        </p>
        <p className="proof-stamp" title={`Checked on ${latest.date}, code ${latest.code}`}>
          <b>Checked {day(latest.date)}</b>
          {latest.code}
        </p>
      </div>
    </article>
  )
}

/** How to read a sheet, on an index card. */
function Key() {
  return (
    <aside className="proof proof-key" style={{ ['--tilt' as string]: '0.8deg' }}>
      <p className="label-mono !text-[var(--paper-mute)]">How to read a sheet</p>
      <dl>
        <dt className="proof-words" aria-hidden="true">
          <i data-on="" style={{ ['--w' as string]: '34px', ['--d' as string]: '0ms' }} />
        </dt>
        <dd>One item that was checked and held up: found, right, or backed by the document.</dd>
        <dt className="proof-words" aria-hidden="true">
          <i style={{ ['--w' as string]: '34px', ['--d' as string]: '0ms' }} />
        </dt>
        <dd>One that didn’t. Nothing is left off a sheet.</dd>
        <dt className="w-[34px]" aria-hidden="true">
          <div className="proof-range">
            <s style={{ left: '10%', width: '70%', ['--p' as string]: '60%' }} />
            <u style={{ left: '60%' }} />
          </div>
        </dt>
        <dd>The 95% range: where the true rate most likely sits, given how many items there were.</dd>
      </dl>
    </aside>
  )
}

/** Where the numbers come from: the judge, the run, the full table. */
function Colophon({ report, table, onTable }: { report: FeatureEvalReport; table: boolean; onTable: () => void }) {
  const reveal = useReveal<HTMLElement>()
  return (
    <aside ref={reveal} data-proof="" className="proof proof-key" style={{ ['--tilt' as string]: '-0.5deg', ['--i' as string]: 2 }}>
      <p className="label-mono !text-[var(--paper-mute)]">Where these come from</p>
      <p className="mt-3 text-[13.5px] leading-relaxed">
        Every statement is judged by {report.judge}, a model that wrote none of the outputs; “partly backed” counts as backed.{' '}
        {report.source === 'live'
          ? 'These are read from the eval queue as you open the page, so a new run shows up here by itself.'
          : 'The eval queue couldn’t be reached just now: this is the copy saved with this release.'}
      </p>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[13.5px] font-medium">
        <button type="button" onClick={onTable} aria-expanded={table} className="underline decoration-[var(--paper-mark)] decoration-2 underline-offset-4">
          {table ? 'Hide the table' : 'Every number as a table'}
        </button>
        <a href={REPORT} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline decoration-[var(--paper-mark)] decoration-2 underline-offset-4">
          The full report
          <ArrowUpRight className="size-3.5" />
        </a>
      </div>
    </aside>
  )
}

/**
 * Every feature's measured quality, from the eval queue's latest run: one proof sheet per feature, each checked
 * item a word on it, highlighted where it held up.
 */
export function FeatureProofs() {
  const [report, setReport] = useState<FeatureEvalReport | null>(null)
  const [failed, setFailed] = useState(false)
  const [table, setTable] = useState(false)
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
      <div className="mt-10 flex flex-wrap items-center gap-4 text-[15px] text-muted-foreground">
        The feature results didn’t load.
        <button type="button" onClick={() => setNonce((n) => n + 1)} className="inline-flex items-center gap-1.5 font-medium text-foreground underline-offset-4 hover:underline">
          <RotateCcw className="size-3.5" />
          Try again
        </button>
      </div>
    )
  }
  if (!report) {
    return (
      <div className="proofs-col mt-10" aria-busy="true" aria-label="Loading the feature results">
        {[0, 1, 2].map((i) => (
          <div key={i} className="proof" style={{ ['--tilt' as string]: `${(i - 1) * 0.35}deg` }}>
            <div className="h-6 w-2/5 rounded bg-[var(--paper-2)]" />
            <div className="mt-3 h-3 w-4/5 rounded bg-[var(--paper-2)]" />
            <Words k={0} n={18 + i * 6} seed={i} />
          </div>
        ))}
      </div>
    )
  }
  if (!report.rows.length) {
    return <Blank className="mt-10">No feature has finished its eval yet. Results appear here as each run completes.</Blank>
  }

  const byFeature = new Map<string, FeatureEvalRow[]>()
  for (const r of report.rows) byFeature.set(r.feature, [...(byFeature.get(r.feature) ?? []), r])
  const order = Object.keys(FEATURES)
  const rank = (n: string) => (order.includes(n) ? order.indexOf(n) : order.length)
  const names = [...byFeature.keys()].sort((a, b) => rank(a) - rank(b))
  const one = names.filter((n) => !FEATURES[n]?.across)
  const across = names.filter((n) => FEATURES[n]?.across)
  const wide = across.find((n) => new Set(byFeature.get(n)!.map((r) => r.variant)).size > 2)
  const side = across.filter((n) => n !== wide)
  const dates = [...new Set(report.rows.map((r) => r.date))].sort()

  return (
    <div className="proofs mt-8">
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] lg:gap-16">
        <p className="max-w-[62ch] text-[15px] leading-relaxed text-muted-foreground">
          Each sheet is one feature, measured on documents it was never tuned on where we had them. Every mark is one item
          that was checked; the highlighter shows the ones that held up. The newest run of each is shown, from {day(dates[0])} to{' '}
          {day(dates[dates.length - 1])}.
        </p>
        <Key />
      </div>

      <p className="label-mono mt-12">From one document</p>
      <div className="proofs-col mt-5">
        {one.map((n, i) => (
          <Sheet key={n} name={n} rows={byFeature.get(n)!} i={i} />
        ))}
      </div>

      {across.length > 0 && (
        <>
          <p className="label-mono mt-8">Across documents</p>
          <div className="proofs-across mt-5">
            {wide && <Sheet name={wide} rows={byFeature.get(wide)!} i={0} wide />}
            <div className="proofs-side">
              {side.map((n, i) => (
                <Sheet key={n} name={n} rows={byFeature.get(n)!} i={i + 1} />
              ))}
              <Colophon report={report} table={table} onTable={() => setTable((t) => !t)} />
            </div>
          </div>
        </>
      )}
      {!across.length && (
        <div className="max-w-md">
          <Colophon report={report} table={table} onTable={() => setTable((t) => !t)} />
        </div>
      )}
      {table && (
        <div className="mt-4 overflow-x-auto scrollbar-thin">
          <DataTable
            head={['Feature', 'Measured', 'Result', '95% range', 'Checked', 'Code']}
            rows={report.rows.map((r) => [
              r.variant ? `${r.feature} (${r.variant})` : r.feature,
              sentence(r.measure),
              r.k != null && r.n != null ? `${r.k} of ${r.n} (${pct(r.k / r.n)})` : `${r.count} in ${r.of} ${r.unit}`,
              r.lo != null && r.hi != null ? `${Math.round(r.lo * 100)}–${Math.round(r.hi * 100)}%` : '–',
              day(r.date),
              r.code,
            ])}
          />
        </div>
      )}
    </div>
  )
}
