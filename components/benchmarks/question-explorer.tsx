'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronDown, CircleSlash, Search, SplitSquareHorizontal } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CONFIG_META, CONFIG_ORDER, TYPE_LABELS, type AnswerReport, type Benchmark } from '@/lib/benchmark'
import { useReveal } from '@/lib/motion'

/**
 * Every benchmark question with one mark per configuration: filled when that
 * configuration's top 5 held the evidence (number = rank), hollow when it missed.
 */
export function QuestionExplorer({ data, show }: { data: Benchmark; /** open this one (pressed somewhere else on the page) */ show?: { id: string; nonce: number } | null }) {
  const ref = useReveal<HTMLElement>()
  const keys = CONFIG_ORDER.filter((k) => data.configs[k])
  const [type, setType] = useState('all')
  const [onlySplit, setOnlySplit] = useState(false)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  useEffect(() => {
    if (!show) return
    setType('all')
    setQ('')
    setOnlySplit(false)
    setAll(true)
    setOpen(show.id)
    const t = setTimeout(() => document.getElementById(`q-${show.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60)
    return () => clearTimeout(t)
  }, [show])
  const answers = useMemo(() => Object.fromEntries((data.answers?.details ?? []).map((d) => [d.id, d])), [data.answers])

  const scores = useMemo(() => {
    const m: Record<string, Record<string, { hit: boolean; rank: number | null; recall: number }>> = {}
    for (const k of keys)
      for (const s of data.configs[k].per_question) {
        m[s.id] ??= {}
        m[s.id][k] = { hit: s['hit@5'] > 0, rank: s.rank, recall: s['recall@5'] }
      }
    return m
  }, [data, keys])

  const types = ['all', ...Array.from(new Set(data.questions.map((x) => x.type)))]
  const list = data.questions.filter((x) => {
    if (type !== 'all' && x.type !== type) return false
    if (q && !`${x.question} ${x.answer}`.toLowerCase().includes(q.toLowerCase())) return false
    if (onlySplit) {
      const s = scores[x.id]
      if (!s) return false
      const hits = keys.map((k) => s[k]?.hit)
      if (hits.every(Boolean) || hits.every((h) => !h)) return false
    }
    return true
  })

  return (
    <section ref={ref} className="reveal">
      <header className="pb-4">
        <h3 className="font-display text-[clamp(1.5rem,1.15rem+1.1vw,2.05rem)]">Every question, and which way found it</h3>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
          A filled mark means the right line was in the first five, and its number is where. A hollow one is a miss. Press a question for the line itself.
        </p>
        <div className="mt-4 flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter questions…"
              className="h-10 w-full rounded-full border border-border bg-card pl-9 pr-4 text-sm outline-none focus:border-foreground/30"
              aria-label="Filter questions"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {types.map((t) => (
              <button
                key={t}
                onClick={() => setType(t)}
                className={cn(
                  'rounded-full px-3 py-1 text-[13px] transition-colors',
                  type === t ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                {t === 'all' ? 'All' : TYPE_LABELS[t] || t}
              </button>
            ))}
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-muted-foreground">
            <input type="checkbox" checked={onlySplit} onChange={(e) => setOnlySplit(e.target.checked)} className="accent-[var(--ink)]" />
            Only where they disagree
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          {keys.map((k, i) => (
            <span key={k} className="flex items-center gap-1">
              <span className="font-mono text-foreground">{i + 1}</span> {CONFIG_META[k].short}
            </span>
          ))}
        </div>
      </header>

      <ul className="divide-y divide-border border-y border-border">
        {(all || q || type !== 'all' || onlySplit ? list : list.slice(0, 10)).map((x) => {
          const s = scores[x.id]
          const isOpen = open === x.id
          return (
            <li key={x.id} id={`q-${x.id}`}>
              <button onClick={() => setOpen(isOpen ? null : x.id)} className="flex w-full cursor-pointer items-start gap-4 py-3.5 text-left transition-colors hover:text-brand" aria-expanded={isOpen}>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15.5px] leading-snug">{x.question}</span>
                  <span className="mt-1 block text-[13px] text-muted-foreground">
                    {TYPE_LABELS[x.type] || x.type} · {x.doc.replace(/\.(pdf|txt|docx)$/, '')}
                  </span>
                </span>
                {s ? (
                  <span className="flex shrink-0 gap-1 pt-0.5" aria-label="Results per configuration">
                    {keys.map((k) => {
                      const r = s[k]
                      return (
                        <span
                          key={k}
                          title={`${CONFIG_META[k].short}: ${r?.hit ? `rank ${r.rank}` : 'missed'}`}
                          className={cn(
                            'flex size-5 items-center justify-center rounded-[4px] font-mono text-[10px]',
                            r?.hit ? (k === data.production_config ? 'bg-[var(--viz-emph)] text-white' : 'bg-[var(--viz-muted)] text-white') : 'border border-border text-transparent',
                          )}
                        >
                          {r?.hit ? r.rank : '·'}
                        </span>
                      )
                    })}
                  </span>
                ) : (
                  <span className="shrink-0 rounded-[4px] border border-dashed border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">abstention test</span>
                )}
                <ChevronDown className={cn('mt-1 size-3.5 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-180')} />
              </button>
              {isOpen && (
                <div className="max-w-3xl space-y-3 pb-6 text-[15px] animate-in fade-in-0 slide-in-from-top-1">
                  <p>
                    <span className="mr-2 text-muted-foreground">The answer:</span>
                    {x.answer}
                  </p>
                  {x.evidence.length > 0 ? (
                    x.evidence.map((e, i) => (
                      <p key={i} className="border-l-2 border-evidence pl-3 text-[13px] text-muted-foreground">
                        <span className="mark-highlight text-foreground">{e}</span>
                      </p>
                    ))
                  ) : (
                    <p className="text-[13px] text-muted-foreground">Not in the document by design: a good answer says so instead of inventing one.</p>
                  )}
                  {answers[x.id] && <ClaimCheck detail={answers[x.id]} />}
                </div>
              )}
            </li>
          )
        })}
        {list.length === 0 && <li className="py-10 text-[15px] text-muted-foreground">No question matches.</li>}
      </ul>
      {!all && !q && type === 'all' && !onlySplit && list.length > 10 && (
        <button onClick={() => setAll(true)} className="mt-5 text-[15px] font-medium underline-offset-4 hover:text-brand hover:underline">
          Show all {list.length}
        </button>
      )}
    </section>
  )
}

const VERDICT = {
  yes: { label: 'Supported', icon: Check, cls: 'text-success' },
  partial: { label: 'Partly supported', icon: SplitSquareHorizontal, cls: 'text-warning' },
  no: { label: 'Unsupported', icon: CircleSlash, cls: 'text-destructive' },
} as const

/** DocuMind's real answer to a benchmark question, with every claim's verdict. */
function ClaimCheck({ detail }: { detail: AnswerReport['details'][number] }) {
  return (
    <div className="mt-3 rounded-lg border border-border bg-surface/60 p-3">
      <p className="label-mono mb-1.5">DocuMind’s answer {detail.abstained ? '· declined' : ''}</p>
      <p className="line-clamp-6 whitespace-pre-wrap text-[13px] leading-relaxed">{detail.answer || '(empty)'}</p>
      {detail.claims.length > 0 && !detail.abstained && (
        <ul className="mt-3 space-y-2 border-t border-border pt-3">
          {detail.claims.map((c, i) => {
            const v = VERDICT[c.supported] ?? VERDICT.no
            return (
              <li key={i} className="flex gap-2.5 text-[12.5px]">
                <v.icon className={cn('mt-0.5 size-3.5 shrink-0', v.cls)} aria-hidden="true" />
                <div className="min-w-0">
                  <p>
                    <span className={cn('mr-1.5 font-medium', v.cls)}>{v.label}</span>
                    <span className="text-foreground/90">{c.text}</span>
                    {c.cited?.length > 0 && <span className="ml-1 font-mono text-[10px] text-muted-foreground">[{c.cited.join(', ')}]</span>}
                  </p>
                  {c.evidence && c.evidence_verified && (
                    <p className="mt-0.5 text-muted-foreground">
                      <span className="mark-highlight text-foreground/80">“{c.evidence}”</span>
                    </p>
                  )}
                  {c.supported_raw && <p className="mt-0.5 text-[11px] text-muted-foreground">Judge said “{c.supported_raw}”, but its quote isn’t in the passages, so it counts as unsupported.</p>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
