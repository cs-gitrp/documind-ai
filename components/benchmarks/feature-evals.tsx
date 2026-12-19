'use client'

import { cn } from '@/lib/utils'
import type { Benchmark } from '@/lib/benchmark'
import { ChartCard, DataTable } from './chart-card'
import highlight from '@/scripts/eval-highlight.results.json'

interface Diff {
  mean: number
  lo: number
  hi: number
  significant: boolean
}
type Parity = Record<'hit@1' | 'hit@5' | 'mrr@5', Diff & Record<string, number>>

export interface FeatureEvals {
  voice?: {
    voices: string[]
    conditions: Record<string, string>
    wer: Record<string, Record<string, number>>
    retrieval?: { n_questions: number; clean: Parity; noisy: Parity }
    answers?: { questions_with_changed_text: number; mean?: number; lo?: number; hi?: number; significant?: boolean; spoken?: number; typed?: number }
    stt_ms_p50?: number
    /** word error rate change from biasing speech-to-text toward the document's own terms (biased − unbiased) */
    vocabulary_effect?: Record<'clean' | 'noisy', { wer_change: number; lo: number; hi: number; significant: boolean }>
  }
  hindi?: {
    questions: number
    hi: { detected: number; retrieval: Parity; answer_language_match: number; localized_refusals: string }
    hinglish: { detected: number; retrieval: Parity; answer_language_match: number; localized_refusals: string }
    correctness_hi_vs_en?: Diff & { n: number; hindi: number; english: number }
  }
  followups?: { summary: { suggestions: number; answerable: number; answerable_rate: number; recovery_suggestions: number } }
  brief?: Record<string, { questions: number; questions_answerable: number; key_numbers_cited_and_verbatim: boolean; summary_all_cited: boolean }>
  /** Visuals 2 (evals/visuals): diagrams and generated pages, checked by an independent judge */
  visuals?: {
    diagrams?: { summary: { asked: number; built: number; judged: number; supported: number | null; boxes_median: number } }
    pages?: { summary: { asked: number; built: number; judged: number; supported: number | null; lockdown_passed: string; facts_kept_median: number } }
  }
}

const pct = (v: number) => `${Math.round(v * 100)}%`
const signed = (v: number) => (Math.abs(v) < 0.005 ? '±0.00' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`)
/** relative cut in word errors from the document's terms, e.g. "27%" */
const cut = (v: NonNullable<FeatureEvals['voice']>, k: 'clean' | 'noisy') => {
  const d = v.vocabulary_effect![k].wer_change
  return pct(-d / (v.wer[k].all - d))
}
const SPAN = 0.25 // the axis runs from -0.25 to +0.25 (a 25-point change either way)

/** One difference with its 95% interval on an axis centred on zero (no difference). */
function DiffRow({ label, d, note }: { label: string; d: Diff; note?: string }) {
  const pos = (v: number) => `${50 + (Math.max(-SPAN, Math.min(SPAN, v)) / SPAN) * 50}%`
  return (
    <div className="grid grid-cols-[minmax(130px,190px)_1fr_7.5rem] items-center gap-4 py-1.5 text-sm" title={`${label}: ${signed(d.mean)} (95% CI ${signed(d.lo)} to ${signed(d.hi)})`}>
      <span className="truncate text-muted-foreground">{label}</span>
      <span className="relative h-5">
        <span className="absolute inset-y-0 left-1/2 w-px bg-foreground/35" />
        <span className="absolute top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-[var(--viz-muted)]" style={{ left: pos(d.lo), right: `calc(100% - ${pos(d.hi)})` }} />
        <span className={cn('absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card', d.significant ? 'bg-[var(--viz-emph)]' : 'bg-foreground')} style={{ left: pos(d.mean) }} />
      </span>
      <span className="text-right font-mono text-[12px] tabular-nums">
        {signed(d.mean)} <span className="text-muted-foreground">{note ?? (d.significant ? '' : '· n.s.')}</span>
      </span>
    </div>
  )
}

/** The scale under a group of rows: −25, 0 and +25 points. */
function Axis() {
  return (
    <div className="grid grid-cols-[minmax(130px,190px)_1fr_7.5rem] gap-4 pt-0.5 font-mono text-[10px] text-muted-foreground" aria-hidden="true">
      <span />
      <span className="relative h-3">
        <span className="absolute left-0">−25</span>
        <span className="absolute left-1/2 -translate-x-1/2">0</span>
        <span className="absolute right-0">+25 pts</span>
      </span>
      <span />
    </div>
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

/** 2.0 features, each measured by its own eval script (evals/voice, evals/hindi, evals/followups, evals/brief, the highlight eval). */
export function FeatureEvals({ data }: { data: Benchmark & { features?: FeatureEvals } }) {
  const f = data.features
  if (!f) return null
  const v = f.voice
  const h = f.hindi
  const tiles: { label: string; value: string; note: string }[] = []
  if (v) tiles.push({ label: 'Speech to text', value: pct(1 - v.wer.clean.all), note: `words right, clean speech · ${pct(1 - v.wer.noisy.all)} with background noise` })
  if (h) tiles.push({ label: 'Answer language', value: pct((h.hi.answer_language_match + h.hinglish.answer_language_match) / 2), note: `Hindi ${pct(h.hi.answer_language_match)} · Hinglish ${pct(h.hinglish.answer_language_match)} answered in the asker’s language` })
  if (f.followups) tiles.push({ label: 'Follow-ups', value: `${f.followups.summary.answerable}/${f.followups.summary.suggestions}`, note: 'suggested questions the document really answers' })
  const vd = f.visuals?.diagrams?.summary
  const vp = f.visuals?.pages?.summary
  if (vd?.supported != null) tiles.push({ label: 'Diagrams', value: pct(vd.supported), note: `of ${vd.judged} boxes and arrows supported by their passage (independent judge) · ${vd.built}/${vd.asked} drawn` })
  if (vp?.supported != null) tiles.push({ label: 'Generated pages', value: pct(vp.supported), note: `of ${vp.judged} page facts supported · ${vp.built}/${vp.asked} made · lockdown ${vp.lockdown_passed}` })
  tiles.push({ label: 'Source highlights', value: `${highlight.summary.exact + highlight.summary.anchors}/${highlight.summary.passages}`, note: 'cited passages found on their PDF page' })

  const parityRows = (name: string, p: Parity) =>
    (['hit@1', 'hit@5', 'mrr@5'] as const).map((m) => <DiffRow key={name + m} label={`${name} · ${m === 'mrr@5' ? 'MRR' : m.replace('hit@', 'Hit@')}`} d={p[m]} />)

  const table: (string | number)[][] = []
  const pushParity = (name: string, p: Parity) =>
    (['hit@1', 'hit@5', 'mrr@5'] as const).forEach((m) => table.push([`${name} ${m}`, signed(p[m].mean), `${signed(p[m].lo)} to ${signed(p[m].hi)}`, p[m].significant ? 'yes' : 'no']))
  if (v?.retrieval) {
    pushParity('Voice, clean', v.retrieval.clean)
    pushParity('Voice, noisy', v.retrieval.noisy)
    const a = v.answers
    const e = v.vocabulary_effect
    if (e) (['clean', 'noisy'] as const).forEach((k) => table.push([`Word errors with document terms, ${k}`, signed(e[k].wer_change), `${signed(e[k].lo)} to ${signed(e[k].hi)}`, e[k].significant ? 'yes' : 'no']))
    if (a?.mean !== undefined) table.push([`Voice answers correct (${a.questions_with_changed_text} questions where speech-to-text changed words)`, signed(a.mean), `${signed(a.lo ?? 0)} to ${signed(a.hi ?? 0)}`, a.significant ? 'yes' : 'no'])
  }
  if (h) {
    pushParity('Hindi', h.hi.retrieval)
    pushParity('Hinglish', h.hinglish.retrieval)
    const c = h.correctness_hi_vs_en
    if (c) table.push(['Hindi answers correct (judge)', signed(c.mean), `${signed(c.lo)} to ${signed(c.hi)}`, c.significant ? 'yes' : 'no'])
  }

  return (
    <ChartCard
      eyebrow="2.0 features"
      title="Talking and asking in Hindi work as well as typing in English"
      takeaway={
        <>
          Every new way of asking is checked against the same benchmark: spoken questions in four voices (clean and with noise), and
          every question translated into Hindi and Hinglish. Each dot is the change in retrieval quality versus typed English, with its
          95% interval; an interval crossing zero means no measurable difference.
        </>
      }
      chart={
        <div className="space-y-6">
          <div className={cn('grid gap-px overflow-hidden rounded-lg border border-border bg-border', tiles.length === 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : tiles.length === 5 ? 'sm:grid-cols-5' : 'sm:grid-cols-3')}>
            {tiles.map((t) => (
              <Tile key={t.label} {...t} />
            ))}
          </div>
          <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
            {v?.retrieval && (
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">
                  Spoken vs typed · {v.voices.length} voices · {v.retrieval.n_questions} questions
                </p>
                {parityRows('Clean', v.retrieval.clean)}
                {parityRows('Noisy', v.retrieval.noisy)}
                {v.answers?.mean !== undefined && (
                  <DiffRow
                    label={`Answers correct · ${v.answers.questions_with_changed_text} reworded`}
                    d={{ mean: v.answers.mean, lo: v.answers.lo ?? 0, hi: v.answers.hi ?? 0, significant: !!v.answers.significant }}
                  />
                )}
                <Axis />
              </div>
            )}
            {h && (
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Hindi and Hinglish vs English · {h.questions} questions</p>
                {parityRows('Hindi', h.hi.retrieval)}
                {parityRows('Hinglish', h.hinglish.retrieval)}
                {h.correctness_hi_vs_en && <DiffRow label="Hindi · answers correct" d={h.correctness_hi_vs_en} />}
                <Axis />
              </div>
            )}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Plain dot: within noise (n.s.); orange: a real difference.
            {h && ` Unanswerable questions got the refusal in the asker’s language: Hindi ${h.hi.localized_refusals}, Hinglish ${h.hinglish.localized_refusals}.`}
            {v?.vocabulary_effect &&
              ` Speech-to-text is primed with the open document’s own terms (codes, acronyms, names): word errors fell ${cut(v, 'clean')} on clean speech and ${cut(v, 'noisy')} with noise${v.vocabulary_effect.clean.significant && v.vocabulary_effect.noisy.significant ? ', both real differences' : ''}.`}
            {v?.stt_ms_p50 !== undefined && ` Median speech-to-text time ${(v.stt_ms_p50 / 1000).toFixed(1)} s.`}
          </p>
        </div>
      }
      table={<DataTable head={['Comparison', 'Change', '95% interval', 'Real difference']} rows={table.length ? table : [['–', '–', '–', '–']]} />}
    />
  )
}
