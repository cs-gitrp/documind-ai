'use client'

import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Plate } from './kit'

const MODELS = [
  {
    id: 'M1',
    name: 'Intent',
    job: 'Reads a message and picks the path: quick reply, search, agent, brief or drawing. In Hindi too.',
    base: 'multilingual-e5-small + a logistic-regression head, ONNX',
    result: 'Macro-F1 0.845 vs 0.659 for the rules it replaced · Hindi 0.84 vs 0.52',
    bars: [['Rules', 0.659, '0.659'], ['M1', 0.845, '0.845']],
    measure: 'Macro-F1 on 296 test messages',
    cost: '5.6 ms · 182 MB',
    src: 'training/m1_intent/results.json',
  },
  {
    id: 'M2',
    name: 'Verifier',
    job: 'Decides whether a passage supports a claim. Sure answers are kept; unsure ones go to a language model.',
    base: 'DeBERTa-v3-xsmall NLI, fine-tuned on 1,478 labelled pairs',
    result: 'M2 first, the LLM when unsure: 90.3% agreement with people vs 88.9% for the LLM alone, with 17% fewer LLM calls',
    bars: [['LLM alone', 0.889, '88.9%'], ['M2 + LLM', 0.903, '90.3%']],
    measure: 'Agreement with people',
    cost: '131 ms a claim',
    src: 'training/m2_verifier/results.json',
    honest: 'On its own it agrees with the LLM 89% of the time: just short of the 90% target, so it never decides alone. Only its confident yes is trusted, right 51 of 53 times.',
  },
  {
    id: 'M3',
    name: 'Search',
    job: 'Turns questions and passages into meaning, so search finds a line that uses other words.',
    base: 'all-MiniLM-L6-v2 fine-tuned on 888 questions written by vetted LLMs, 23 s on a Kaggle T4',
    result: 'Recall@5 0.644 vs 0.534 when searching by meaning alone, on 146 questions from 3 held-out documents',
    bars: [['Base', 0.534, '0.534'], ['M3', 0.644, '0.644']],
    measure: 'Recall@5, by meaning alone',
    cost: 'The same size and speed as the base model',
    src: 'training/m3_retrieval/results.json',
    honest: 'In the full search, with word matching and the reranker, it moved 73% to 74%: not a clear gain, and the benchmark didn’t change (Hit@1 0.88 both). So the base model stays the default.',
  },
  {
    id: 'M4',
    name: 'Entities',
    job: 'Finds the people, dates, amounts and places in a passage, for maps and to keep cached answers exact.',
    base: 'GLiNER multi v2.1, zero-shot, ONNX with numpy decoding',
    result: 'Precision 68% vs 34% raw · output identical to the library on 21 of 21 passages',
    bars: [['Raw', 0.34, '34%'], ['M4', 0.68, '68%']],
    measure: 'Precision',
    cost: 'CPU only',
    src: 'training/m4_entities/',
  },
] as const

/** 9.1 Specimen sheets: one job each, and the result that earned it a place. */
export function Trained() {
  return (
    <div className="specimens">
      {MODELS.map((m, i) => (
        <Plate
          key={m.id}
          no={`9.${i + 1}`}
          title={`${m.id} · ${m.name}`}
          caption={m.job}
          specs={[
            { label: 'Built on', value: m.base },
            { label: 'Result', value: m.result, src: m.src },
            { label: 'Cost', value: m.cost },
          ]}
        >
          <div className="mspecimen">
            <span className="mspecimen-id">{m.id}</span>
            <div className="mspecimen-bars">
              <p className="label-mono">{m.measure}</p>
              {m.bars.map(([name, v, label], j) => (
                <div key={name} className={cn('mspecimen-bar', j === m.bars.length - 1 && 'is-ours')}>
                  <span>{name}</span>
                  <span className="mspecimen-track">
                    <span className="mspecimen-fill" style={{ ['--v' as string]: v }} />
                  </span>
                  <span className="mspecimen-num">{label}</span>
                </div>
              ))}
            </div>
            {'honest' in m && <p className="mspecimen-honest">{m.honest}</p>}
          </div>
        </Plate>
      ))}
    </div>
  )
}

const CLOCK = [
  { every: 'Every push', what: 'Lint, 700+ tests, and the search benchmark. The build fails below Hit@5 0.95 or MRR 0.88.' },
  { every: 'Every 15 min', what: 'The live site is checked from outside.' },
  { every: 'Every 30 min', what: 'Feature evals: voice, Hindi, scans, tables, compare, visuals and more.' },
  { every: 'Every 6 h', what: 'Answer quality, judged claim by claim.' },
  { every: 'Every night', what: '20 real answers sampled and judged on the server.' },
  { every: 'Every week', what: 'Dependencies audited for known holes.' },
] as const

/** 10.1 The measuring clock: what runs when, and where the results are. */
export function Measured() {
  return (
    <Plate
      no="10.1"
      title="The measuring clock"
      wide
      caption={
        <>
          A number on this page is only true until the next change. So the measurements run on their own, on a schedule, and a change that makes search worse can’t be merged. The full results, question by question, are on the{' '}
          <Link href="/benchmarks" className="manual-link">
            Benchmarks page <ArrowRight className="inline size-3.5" />
          </Link>
        </>
      }
      specs={[
        { label: 'Gate', value: 'hybrid Hit@5 ≥ 0.85 · reranked Hit@5 ≥ 0.95 · MRR ≥ 0.88', src: '.github/workflows/ci.yml' },
        { label: 'Suites', value: '30, each with its results file', src: 'evals/' },
      ]}
    >
      <ol className="clock">
        {CLOCK.map((c, i) => (
          <li key={c.every} style={{ ['--i' as string]: i }}>
            <span className="clock-every">{c.every}</span>
            <span className="clock-what">{c.what}</span>
          </li>
        ))}
      </ol>
    </Plate>
  )
}

const UNPROVEN = [
  'The benchmark is small: the agent’s multi-step result rests on 6 questions.',
  'Answer quality leans on one model as judge; its agreement with people is measured only for the verifier.',
  'Four of the 24 held-out attacks still get through. They are listed, not hidden.',
] as const

/** 10.2 What isn't proven yet, said on the same page as what is. */
export function Unproven() {
  return (
    <aside className="unproven">
      <p className="label-mono">Not proven yet</p>
      <ul>
        {UNPROVEN.map((u) => (
          <li key={u}>{u}</li>
        ))}
      </ul>
    </aside>
  )
}
