'use client'

import { type Benchmark } from '@/lib/benchmark'
import { ChartCard, DataTable } from './chart-card'

interface Row {
  key: string
  label: string
  hint: string
  value: number | null
  ci?: { lo: number; hi: number }
  /** true when lower is better (e.g. wrongly declining) */
  invert?: boolean
  n: string
}

const pct = (v: number) => `${Math.round(v * 100)}%`

/**
 * Meter list: one named ratio per row, each against its own whole (0–100%),
 * with the 95% interval drawn as a band where we have one.
 */
export function AnswerQuality({ data }: { data: Benchmark }) {
  const rep = data.answers
  if (!rep) return null
  const s = rep.summary
  const rows: Row[] = [
    { key: 'groundedness', label: 'Grounded claims', hint: 'Claims backed by the retrieved passages (partial support counts half)', value: s.groundedness, ci: rep.ci95.groundedness, n: `${s.n_judged - (s.n_unanswerable ?? 0)} answers` },
    { key: 'citation_accuracy', label: 'Citations that check out', hint: 'Cited passage actually supports the claim', value: s.citation_accuracy, n: 'cited claims' },
    { key: 'citation_coverage', label: 'Claims with a citation', hint: 'Share of claims carrying a [n] marker', value: s.citation_coverage, n: 'all claims' },
    { key: 'correctness', label: 'Correct answers', hint: 'Agrees with the human reference answer', value: s.correctness, ci: rep.ci95.correctness, n: `${s.n_answerable} answerable` },
    { key: 'abstention_rate', label: 'Declines when it should', hint: 'Says "not in the document" for unanswerable questions', value: s.abstention_rate, n: `${s.n_unanswerable} unanswerable` },
    { key: 'false_abstention_rate', label: 'Declines when it shouldn’t', hint: 'Refuses although the answer was retrieved (lower is better)', value: s.false_abstention_rate, invert: true, n: `${s.n_answerable} answerable` },
  ]

  const chart = (
    <div className="space-y-4">
      {rows.map((r) => (
        <div key={r.key} className="grid grid-cols-1 gap-x-5 gap-y-1.5 sm:grid-cols-[minmax(190px,240px)_1fr_4rem] sm:items-center">
          <div className="min-w-0">
            <p className="text-[13px] font-medium">{r.label}</p>
            <p className="text-[11px] leading-snug text-muted-foreground">{r.hint}</p>
          </div>
          <div className="relative h-2.5 rounded-full bg-border/70" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={r.value == null ? undefined : Math.round(r.value * 100)} aria-label={r.label}>
            {r.ci && (
              <span
                className="absolute inset-y-[-3px] rounded-full bg-[var(--viz-emph)]/15"
                style={{ left: `${r.ci.lo * 100}%`, width: `${Math.max(0.5, (r.ci.hi - r.ci.lo) * 100)}%` }}
                title={`95% CI ${pct(r.ci.lo)}–${pct(r.ci.hi)}`}
              />
            )}
            {r.value != null && (
              <span
                className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-700 ease-[var(--ease-out-expo)]"
                style={{ width: `${Math.max(1, r.value * 100)}%`, background: r.invert ? 'var(--viz-muted)' : 'var(--viz-emph)' }}
              />
            )}
          </div>
          <p className="text-right font-mono text-sm tabular-nums">
            {r.value == null ? '–' : pct(r.value)}
            <span className="block text-[10px] text-muted-foreground">{r.n}</span>
          </p>
        </div>
      ))}
      <p className="pt-1 text-xs leading-relaxed text-muted-foreground">
        Judged by {rep.judge_models.join(', ')}. The judge must quote the passage behind every claim it accepts; quotes are checked against the
        retrieved text, and {s.claims_downgraded} unverifiable claim{s.claims_downgraded === 1 ? ' was' : 's were'} scored as unsupported. Shaded band: 95% interval.
      </p>
    </div>
  )

  const table = (
    <DataTable
      head={['Metric', 'Result', '95% CI', 'Over']}
      rows={rows.map((r) => [r.label, r.value == null ? '–' : pct(r.value), r.ci ? `${pct(r.ci.lo)}–${pct(r.ci.hi)}` : '–', r.n])}
    />
  )

  const g = s.groundedness
  const claims = rep.details.flatMap((d) => (d.abstained ? [] : d.claims))
  const partial = claims.filter((c) => c.supported === 'partial').length
  const unsupported = claims.filter((c) => c.supported === 'no').length
  const gapReason =
    partial + unsupported === 0
      ? 'Every claim is backed by the passages.'
      : partial >= unsupported
        ? `The gap is mostly embellishment: ${partial} claims add detail the document doesn’t state, ${unsupported} are unsupported outright.`
        : `${unsupported} claims are unsupported outright and ${partial} add detail the document doesn’t state.`
  return (
    <ChartCard
      eyebrow="Answer quality"
      title="Are the answers grounded, cited and honest?"
      takeaway={
        g != null && s.correctness != null
          ? `${pct(s.correctness)} of answers are correct, and ${pct(g)} of claims are backed by the passages. ${gapReason}`
          : 'Claims are checked one by one against the passages the answer was built from.'
      }
      chart={chart}
      table={table}
    />
  )
}
