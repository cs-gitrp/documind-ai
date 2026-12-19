'use client'

import './field.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { usePrefersReducedMotion } from '@/lib/motion'
import { CONFIG_META, CONFIG_ORDER, TYPE_LABELS, fmtMs, type Benchmark } from '@/lib/benchmark'
import { Rise } from '@/components/shared/rise'

const PLAIN: Record<string, { name: string; line: string }> = {
  dense: { name: 'By meaning', line: 'Finds passages that mean something close to the question.' },
  bm25: { name: 'By word', line: 'Finds passages that use the question’s own words.' },
  hybrid: { name: 'Both at once', line: 'The two lists, merged into one.' },
  hybrid_rerank: { name: 'Then read again', line: 'A second model reads the best twenty and puts them in order.' },
  hyde_rerank_q: { name: 'With a guessed answer', line: 'Searches with an answer it made up first. It didn’t help.' },
  hyde_rerank_hyde: { name: 'The old mistake', line: 'Put in order by the made-up answer. Found here, and fixed.' },
}
const PLACE = ['', 'first', 'second', 'third', 'fourth', 'fifth']

/** A number that rolls to its next value. */
function Roll({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const at = useRef(0)
  const reduced = usePrefersReducedMotion()
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const from = at.current
    at.current = to
    if (reduced) {
      el.textContent = String(to)
      return
    }
    const t0 = performance.now()
    let raf = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - t0) / 900)
      el.textContent = String(Math.round(from + (to - from) * (1 - Math.pow(1 - t, 4))))
      if (t < 1) raf = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(raf)
  }, [to, reduced])
  return <span ref={ref}>0</span>
}

/**
 * The benchmark, drawn. Each little page is a question; its five lines are the first five passages found for it,
 * and the marked line is the right one. Change how it searches and the marks move.
 */
export function Field({ data, onQuestion }: { data: Benchmark; onQuestion: (id: string) => void }) {
  const stages = CONFIG_ORDER.filter((k) => data.configs[k])
  const prod = data.production_config
  const [stage, setStage] = useState<string>(stages[0])
  const [playing, setPlaying] = useState(true)
  const [over, setOver] = useState<string | null>(null)
  const reduced = usePrefersReducedMotion()
  const questions = useMemo(() => {
    const scored = new Set(data.configs[stages[0]].per_question.map((s) => s.id))
    return data.questions.filter((q) => scored.has(q.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])
  const rank = useMemo(() => new Map(data.configs[stage].per_question.map((s) => [s.id, s.rank])), [data, stage])

  // once through, from the first way of searching to the one in use
  useEffect(() => {
    if (!playing) return
    if (reduced) {
      setStage(prod)
      setPlaying(false)
      return
    }
    const i = stages.indexOf(stage as (typeof stages)[number])
    if (stage === prod || i === stages.length - 1) {
      setPlaying(false)
      return
    }
    const t = setTimeout(() => setStage(stages[i + 1]), 2300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, stage, reduced])

  const c = data.configs[stage]
  const hovered = questions.find((q) => q.id === over)
  const r = over ? rank.get(over) : null

  return (
    <section className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-[clamp(2rem,5vw,6rem)] gap-y-14 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1fr)]">
      <div>
        <h1 className="page-title">
          <Rise text={'How often is\nit *right?*'} />
        </h1>
        <p className="mt-9 font-display text-[clamp(5rem,2rem+9vw,10.5rem)] !leading-[0.82] !tracking-[-0.06em] tabular-nums">
          <Roll to={Math.round(c['hit@1'] * 100)} />
          <span className="text-brand">%</span>
        </p>
        <p className="mt-5 text-[17px]">
          of the time, the right line came <mark className="rounded-[3px] bg-highlight px-1 text-foreground">first</mark>.
        </p>
        <p className="mt-1 text-[15px] text-muted-foreground">
          {Math.round(c['hit@5'] * 100)}% in the first five. {fmtMs(c.latency_ms_p50)} a search.
        </p>

        <div className="mt-9" role="radiogroup" aria-label="Way of searching">
          {stages.map((k) => {
            const on = k === stage
            const v = data.configs[k]['hit@1']
            return (
              <div key={k}>
                <button
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    setPlaying(false)
                    setStage(k)
                  }}
                  title={CONFIG_META[k].detail}
                  className={cn('field-stage group', on && 'field-stage-on')}
                >
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-[16px] transition-colors', on ? 'font-medium text-foreground' : 'text-muted-foreground group-hover:text-foreground')}>
                      {PLAIN[k]?.name ?? CONFIG_META[k].short}
                      {k === prod && <span className="ml-2.5 text-[13px] font-normal text-brand">in use</span>}
                    </span>
                    <span className="field-line">
                      <span className="block overflow-hidden text-[14px] leading-snug text-muted-foreground">{PLAIN[k]?.line ?? CONFIG_META[k].detail}</span>
                    </span>
                  </span>
                  <span className={cn('font-mono text-[13px] tabular-nums', on ? 'text-foreground' : 'text-muted-foreground')}>{Math.round(v * 100)}%</span>
                </button>
              </div>
            )
          })}
        </div>
        <button
          onClick={() => {
            setStage(stages[0])
            setPlaying(true)
          }}
          className={cn('mt-4 inline-flex items-center gap-2 text-[14px] text-muted-foreground transition-opacity hover:text-foreground', playing && 'opacity-0')}
        >
          <RotateCcw className="size-3.5" /> Watch it again
        </button>
      </div>

      <div className="lg:sticky lg:top-8">
        <div className="field" onMouseLeave={() => setOver(null)}>
          {questions.map((q, i) => {
            const n = rank.get(q.id) ?? null
            const found = n != null && n <= 5
            return (
              <button
                key={q.id}
                className={cn('field-page', !found && 'field-miss', over && over !== q.id && 'field-quiet')}
                style={{ ['--r' as string]: found ? n! - 1 : 5, ['--i' as string]: i }}
                onMouseEnter={() => setOver(q.id)}
                onFocus={() => setOver(q.id)}
                onClick={() => onQuestion(q.id)}
                aria-label={`${q.question} ${found ? `Right line came ${PLACE[n!]}.` : 'Not in the first five.'}`}
              >
                <i />
                <i />
                <i />
                <i />
                <i />
                <b />
              </button>
            )
          })}
        </div>
        <div className="mt-6 min-h-[5.4rem] text-[14px] leading-relaxed" aria-live="polite">
          {hovered ? (
            <div key={hovered.id} className="animate-in fade-in-0 duration-200">
              <p className="text-[16px] leading-snug">{hovered.question}</p>
              <p className="mt-1 text-muted-foreground">
                {TYPE_LABELS[hovered.type] ?? hovered.type}. {r != null && r <= 5 ? `The right line came ${PLACE[r]}.` : 'The right line wasn’t in the first five.'} Press for the answer.
              </p>
            </div>
          ) : (
            <p className="max-w-md text-muted-foreground">
              Each page is one of {questions.length} questions. Its five lines are the first five passages found, and the marked one is right. A dashed page is a miss.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
