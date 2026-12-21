'use client'

import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { STATIONS } from './facts'
import { Specs } from './kit'

/**
 * Chapter 1: one question, end to end. The figure stays on screen; the text beside it walks through the six
 * stations, and the figure shows what happens at the one you're reading. Passages are drawn as ruled slips, not
 * invented text: the drawing is the mechanism, the numbers are measured.
 */
export function Journey() {
  const [at, setAt] = useState(0)
  const steps = useRef<(HTMLElement | null)[]>([])

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setAt(Number((e.target as HTMLElement).dataset.i))
      },
      { rootMargin: '-45% 0px -50% 0px' },
    )
    steps.current.forEach((s) => s && io.observe(s))
    return () => io.disconnect()
  }, [])

  return (
    <div className="journey">
      <div className="journey-stick">
        <div className="journey-figure mplate sheet" data-at={STATIONS[at].key}>
          <div className="plate-bar">
            <span className="label-mono plate-no">Plate 1.{at + 1}</span>
            <span className="plate-title">{STATIONS[at].name}</span>
          </div>
          <Rail at={at} />
          <div className="station-view" key={at}>
            <StationView k={STATIONS[at].key} />
          </div>
        </div>
      </div>
      <ol className="journey-steps">
        {STATIONS.map((s, i) => (
          <li key={s.key} ref={(el) => void (steps.current[i] = el)} data-i={i} className={cn('journey-step', i === at && 'is-here')}>
            <p className="label-mono">
              1.{i + 1} · {s.name}
            </p>
            <p className="journey-what">{s.what}</p>
            {/* phones: no room for a figure that stays put, so each step carries its own */}
            <div className="journey-inline sheet" aria-hidden="true">
              <StationView k={s.key} />
            </div>
            <Specs items={s.specs} />
          </li>
        ))}
      </ol>
    </div>
  )
}

/** The track of six stations, with the question's slip parked at the current one. */
function Rail({ at }: { at: number }) {
  return (
    <div className="rail" style={{ ['--at' as string]: at, ['--n' as string]: STATIONS.length }}>
      <span className="rail-line" />
      <span className="rail-done" />
      {STATIONS.map((s, i) => (
        <span key={s.key} className={cn('rail-stop', i < at && 'is-past', i === at && 'is-here')} title={s.name}>
          <span className="rail-dot" />
          <span className="rail-name">{s.name}</span>
        </span>
      ))}
      <span className="rail-slip" aria-hidden="true">
        <span className="slip-hop" key={at}>
          <span className="slip-q">?</span>
        </span>
      </span>
    </div>
  )
}

const ROUTES = [
  ['smalltalk', 'Quick reply'],
  ['fact', 'One search'],
  ['opinion', 'One search, weighed'],
  ['multi_part', 'Research agent'],
  ['summary', 'The brief'],
  ['visual', 'A drawing'],
] as const

/** The reranker at work: the merged order first, then every pair scored, and the right passage climbs to the top. */
function Rerank() {
  const [done, setDone] = useState(false)
  useEffect(() => {
    const t = window.setTimeout(() => setDone(true), 900)
    return () => clearTimeout(t)
  }, [])
  // merged order from the search: 3, 7, 9, 12. Reranked: 9 first.
  const rows = [
    { n: 3, score: 0.34, before: 0, after: 1 },
    { n: 7, score: 0.12, before: 1, after: 2 },
    { n: 9, score: 0.91, before: 2, after: 0 },
    { n: 12, score: 0.05, before: 3, after: 3 },
  ]
  return (
    <div className={cn('sv-rerank', done && 'is-done')}>
      <div className="sv-rerank-rows">
        {rows.map((r) => (
          <div key={r.n} className="sv-bar" style={{ ['--s' as string]: done ? r.score : 0, ['--to' as string]: done ? r.after : r.before }}>
            <Slip n={r.n} mark={r.n === 9} />
            <span className="sv-track">
              <span className="sv-fill" />
            </span>
            <span className="sv-score">{done ? r.score.toFixed(2) : '…'}</span>
          </div>
        ))}
      </div>
      <p className="sv-note">p9 was third after search. Read beside the question, it scores highest and climbs to the top. Each pair is scored on its own, so a score never depends on its neighbours.</p>
    </div>
  )
}

/** A passage, drawn: a slip with ruled lines and its number. */
function Slip({ n, mark, className, style }: { n: number; mark?: boolean; className?: string; style?: React.CSSProperties }) {
  return (
    <span className={cn('pslip', mark && 'is-mark', className)} style={style}>
      <span className="pslip-n">p{n}</span>
      <span className="pslip-lines" />
    </span>
  )
}

function StationView({ k }: { k: string }) {
  if (k === 'route')
    return (
      <div className="sv-route">
        <p className="sv-question">“How much notice does the lease ask for before moving out?”</p>
        <ul className="sv-routes">
          {ROUTES.map(([key, name], i) => (
            <li key={key} className={cn(key === 'fact' && 'is-picked')} style={{ ['--i' as string]: i }}>
              <span className="label-mono">{key}</span>
              {name}
            </li>
          ))}
        </ul>
        <p className="sv-note">
          <span className="label-mono">⟦route⟧</span> fact: one search, then every claim is checked
        </p>
      </div>
    )
  if (k === 'search')
    return (
      <div className="sv-search">
        <div className="sv-col">
          <p className="label-mono">By meaning · FAISS</p>
          {[7, 3, 12, 5].map((n, i) => (
            <Slip key={n} n={n} mark={n === 9} style={{ ['--i' as string]: i }} />
          ))}
        </div>
        <div className="sv-col">
          <p className="label-mono">By words · BM25</p>
          {[3, 9, 7, 14].map((n, i) => (
            <Slip key={n} n={n} mark={n === 9} style={{ ['--i' as string]: i }} />
          ))}
        </div>
        <div className="sv-col sv-fused">
          <p className="label-mono">Merged · RRF</p>
          {[3, 7, 9, 12].map((n, i) => (
            <Slip key={n} n={n} mark={n === 9} className="is-flying" style={{ ['--i' as string]: i + 4, ['--from' as string]: i % 2 ? '-210%' : '-105%' }} />
          ))}
        </div>
        <p className="sv-formula">
          score = 0.6 / (60 + rank<sub>meaning</sub>) + 0.4 / (60 + rank<sub>words</sub>)
        </p>
      </div>
    )
  if (k === 'rerank') return <Rerank />
  if (k === 'write')
    return (
      <div className="sv-write">
        <p className="sv-answer">
          <span className="sv-line" style={{ ['--w' as string]: '92%', ['--i' as string]: 0 }} />
          <span className="sv-line" style={{ ['--w' as string]: '64%', ['--i' as string]: 1 }} />
          <span className="cite">1</span>
          <span className="sv-line" style={{ ['--w' as string]: '86%', ['--i' as string]: 2 }} />
          <span className="sv-line" style={{ ['--w' as string]: '40%', ['--i' as string]: 3 }} />
          <span className="cite">2</span>
        </p>
        <div className="sv-markers">
          {['⟦step⟧ searched', '⟦claims⟧ 4', '⟦coverage⟧ full', '⟦guard⟧ ok'].map((m, i) => (
            <span key={m} className="label-mono" style={{ ['--i' as string]: i }}>
              {m}
            </span>
          ))}
        </div>
      </div>
    )
  if (k === 'check')
    return (
      <ul className="sv-check">
        {[
          ['Claim 1', 'M2', 'sure'],
          ['Claim 2', 'M2', 'sure'],
          ['Claim 3', 'LLM', 'unsure, so asked'],
          ['Claim 4', 'M2', 'sure'],
        ].map(([c, who, how], i) => (
          <li key={c} style={{ ['--i' as string]: i }} className={cn(who === 'LLM' && 'is-llm')}>
            <span className="sv-claim">{c}</span>
            <span className="label-mono">{who}</span>
            <span className="sv-how">{how}</span>
            <Check className="sv-tick" />
          </li>
        ))}
      </ul>
    )
  return (
    <div className="sv-remember">
      <div className="sv-drawer">
        <span className="sv-card" />
        <span className="sv-card" />
        <span className="sv-card is-new" />
      </div>
      <p className="sv-note">Same meaning (cosine ≥ 0.95) and the same numbers and names: answered from here, instantly.</p>
    </div>
  )
}
