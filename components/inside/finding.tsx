'use client'

import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { Knob, Plate } from './kit'

// evals/benchmark/RESULTS.md: 48 answerable questions, top_k 5, chunks 1024/128
const LADDER = [
  { key: 'dense', name: 'Meaning only', sub: 'FAISS vectors', hit1: 0.46, hit5: 0.83, mrr: 0.62, ms: 5 },
  { key: 'bm25', name: 'Words only', sub: 'BM25', hit1: 0.52, hit5: 0.79, mrr: 0.63, ms: 6 },
  { key: 'hybrid', name: 'Both, merged', sub: 'RRF', hit1: 0.6, hit5: 0.9, mrr: 0.71, ms: 12, vs: '+0.15 over meaning only [+0.02, +0.27]; +0.08 over words only [−0.04, +0.21], within noise' },
  { key: 'rerank', name: 'Then reranked', sub: 'cross-encoder · shipped', hit1: 0.88, hit5: 0.98, mrr: 0.92, ms: 905, vs: '+0.27 over merged [+0.15, +0.42]' },
  { key: 'hyde', name: 'Reranked on a draft', sub: 'the bug it found', hit1: 0.65, hit5: 0.83, mrr: 0.72, ms: 1314, vs: '−0.23 against the question [−0.35, −0.12]: fixed, HyDE now off' },
] as const

/**
 * 3.1 The ladder: each stage of search, measured on the same 48 questions. Step through it and the bars show what
 * each one bought, with its confidence interval, including the stage that made things worse and why.
 */
export function Ladder() {
  const [at, setAt] = useState(3)
  const s = LADDER[at]
  return (
    <Plate
      no="3.1"
      title="Every stage, measured"
      wide
      caption={
        <>
          Each step was kept only if it moved the numbers beyond noise: a paired bootstrap, 10,000 resamples, 95% intervals. That is how the reranker earned its place, how “hybrid beats both” was corrected to “beats meaning-only”, and how a bug showed up: chat was reranking against a drafted answer instead of your question.
        </>
      }
      specs={[
        { label: 'Questions', value: '54 (48 answerable), judged by evidence quote', src: 'evals/benchmark/questions.jsonl' },
        { label: 'Results', value: 'every configuration, every interval', src: 'evals/benchmark/RESULTS.md' },
      ]}
    >
      <div className="ladder">
        <ol className="ladder-steps" role="radiogroup" aria-label="Search configuration">
          {LADDER.map((l, i) => (
            <li key={l.key}>
              <button type="button" role="radio" aria-checked={i === at} className={cn('ladder-step', i === at && 'is-on', l.key === 'hyde' && 'is-bug')} onClick={() => setAt(i)}>
                <span className="label-mono">{String(i + 1).padStart(2, '0')}</span>
                <span className="ladder-name">{l.name}</span>
                <span className="ladder-sub">{l.sub}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="ladder-bars">
          {(
            [
              ['Right passage first', 'Hit@1', s.hit1],
              ['Right passage in the top 5', 'Hit@5', s.hit5],
              ['How high, on average', 'MRR@5', s.mrr],
            ] as const
          ).map(([name, key, v]) => (
            <div key={key} className="ladder-bar">
              <span className="ladder-label">
                {name} <span className="label-mono">{key}</span>
              </span>
              <span className="ladder-track">
                {LADDER.map((l, i) => (
                  <span key={l.key} className="ladder-ghost" style={{ ['--v' as string]: key === 'Hit@1' ? l.hit1 : key === 'Hit@5' ? l.hit5 : l.mrr, opacity: i === at ? 0 : 0.18 }} />
                ))}
                <span className={cn('ladder-fill', s.key === 'hyde' && 'is-bug')} style={{ ['--v' as string]: v }} />
              </span>
              <span className="ladder-num">{v.toFixed(2)}</span>
            </div>
          ))}
          <p className="ladder-foot">
            <span className="label-mono">{s.ms.toLocaleString()} ms</span> to search
            {'vs' in s && <span className="ladder-vs">{s.vs}</span>}
          </p>
        </div>
      </div>
    </Plate>
  )
}

/** 3.2 Why the agent splits questions: the reranker scores a two-part question near zero, and each half well. */
export function Split() {
  const [split, setSplit] = useState(false)
  const rows = split
    ? [
        ['Where can I find the full report?', 0.1],
        ['What was the gross margin?', 0.66],
      ]
    : [['Where can I find the full report, and what was the gross margin?', 0.0005]]
  return (
    <Plate
      no="3.2"
      title="One question, or two"
      caption="A cross-encoder judges how well one passage answers one question. Ask two things at once and no passage answers both, so the best one scores almost nothing. Split, each half finds its own line. This measurement is why the agent plans sub-questions."
      specs={[{ label: 'Scores', value: 'against the best passage, from the case study', src: 'docs/CASE_STUDY.md' }]}
    >
      <div className="split">
        {rows.map(([q, score]) => (
          <div key={q as string} className="split-row">
            <p className="split-q">“{q}”</p>
            <span className="split-track">
              <span className="split-fill" style={{ ['--v' as string]: Math.max(0.006, score as number) }} />
            </span>
            <span className="split-num">{(score as number) < 0.01 ? (score as number).toFixed(4) : (score as number).toFixed(2)}</span>
          </div>
        ))}
        <Knob on={split} onClick={() => setSplit((v) => !v)}>
          {split ? 'Ask it as one' : 'Split the question'}
        </Knob>
      </div>
    </Plate>
  )
}

/** 3.3 Reciprocal rank fusion, worked: drag the weight between meaning and words and watch the merged order. */
export function Fusion() {
  // a worked example of the formula: where six passages ranked in each list
  const ranks: Record<string, [number, number]> = { p3: [2, 1], p7: [1, 3], p9: [6, 2], p12: [3, 5], p5: [4, 6], p14: [5, 4] }
  const [w, setW] = useState(0.6)
  const merged = useMemo(
    () =>
      Object.entries(ranks)
        .map(([id, [m, b]]) => ({ id, m, b, score: w / (60 + m) + (1 - w) / (60 + b) }))
        .sort((a, b) => b.score - a.score),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [w],
  )
  return (
    <Plate
      no="3.3"
      title="Two lists, one order"
      caption="Scores from two different searches can’t be compared, but their ranks can. Each passage earns weight ÷ (60 + its rank) from each list; the 60 stops one first place from deciding everything. A worked example: drag the weight and the merged order changes."
      specs={[{ label: 'Shipped', value: '0.6 meaning · 0.4 words · k = 60 · 4 × top k candidates', src: 'services/retrieval.py' }]}
    >
      <div className="fusion">
        <label className="cutter-knob">
          <span>Words</span>
          <input type="range" min={0} max={1} step={0.05} value={w} onChange={(e) => setW(+e.target.value)} aria-label="Weight on meaning" />
          <span>Meaning</span>
          <span className="label-mono">{w.toFixed(2)}</span>
        </label>
        <ol className="fusion-list">
          {merged.map((r, i) => (
            <li key={r.id} style={{ ['--to' as string]: i }} className={cn(r.id === 'p3' && 'is-mark')}>
              <span className="pslip-n">{r.id}</span>
              <span className="label-mono">meaning #{r.m}</span>
              <span className="label-mono">words #{r.b}</span>
              <span className="fusion-score">{(r.score * 1000).toFixed(2)}</span>
            </li>
          ))}
        </ol>
        {Math.abs(w - 0.6) > 0.01 && (
          <button type="button" className="cutter-reset" onClick={() => setW(0.6)}>
            Back to 0.6, as shipped
          </button>
        )}
      </div>
    </Plate>
  )
}
