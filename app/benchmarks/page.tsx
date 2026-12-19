'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, FileText, FlaskConical } from 'lucide-react'
import { cn } from '@/lib/utils'
import { GithubIcon, btn } from '@/components/shared/brand'
import { MarkerRow } from '@/components/shared/marker'
import { Blank, Page } from '@/components/shared/page'
import { Rise } from '@/components/shared/rise'
import { Field } from '@/components/benchmarks/field'
import { AblationChart } from '@/components/benchmarks/ablation-chart'
import { TradeoffScatter } from '@/components/benchmarks/tradeoff-scatter'
import { TypeHeatmap } from '@/components/benchmarks/type-heatmap'
import { QuestionExplorer } from '@/components/benchmarks/question-explorer'
import { SignificanceChart } from '@/components/benchmarks/significance-chart'
import { SensitivityCard } from '@/components/benchmarks/sensitivity-card'
import { AnswerQuality } from '@/components/benchmarks/answer-quality'
import { AgentVsRag } from '@/components/benchmarks/agent-vs-rag'
import { UserFeedback } from '@/components/benchmarks/user-feedback'
import { LiveEval } from '@/components/benchmarks/live-eval'
import { FeatureEvals } from '@/components/benchmarks/feature-evals'
import { fmt2, fmtMs, getBenchmark, signed, type Benchmark } from '@/lib/benchmark'
import { useReveal } from '@/lib/motion'

const REPO = 'https://github.com/cs-gitrp/documind-backend/tree/main/evals/benchmark'

const CHAPTERS = [
  ['field', 'The result'],
  ['finding', 'Finding the line'],
  ['answering', 'Writing the answer'],
  ['speaking', 'Voice and Hindi'],
  ['life', 'In real use'],
  ['questions', 'Every question'],
  ['method', 'How it’s measured'],
] as const

/** Where you are in the study, and a way to anywhere else in it. */
function Spy() {
  const [at, setAt] = useState<string>('field')
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setAt(e.target.id)), { rootMargin: '-25% 0px -70% 0px' })
    CHAPTERS.forEach(([id]) => {
      const el = document.getElementById(id)
      if (el) io.observe(el)
    })
    return () => io.disconnect()
  }, [])
  return (
    <div className="spy-row -mx-5 overflow-x-auto px-5 py-3 scrollbar-none sm:-mx-10 sm:px-10">
      <MarkerRow as="nav" aria-label="Chapters" className="-mx-3 flex w-max">
        {CHAPTERS.map(([id, label]) => (
          <button
            key={id}
            data-marked={at === id ? 'true' : undefined}
            onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className={cn('whitespace-nowrap rounded-md px-3 py-1 text-[14px] transition-colors', at === id ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground')}
          >
            {label}
          </button>
        ))}
      </MarkerRow>
    </div>
  )
}

function Chapter({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-16 pt-28">
      <h2 className="page-title !text-[clamp(2rem,1.1rem+2.8vw,3.6rem)]">
        <Rise text={title} />
      </h2>
      <div className="mt-2">{children}</div>
    </section>
  )
}

/** What was learned, and what changed because of it. */
function Finding({ title, body, action, i }: { title: string; body: React.ReactNode; action: string; i: number }) {
  return (
    <li className="stagger-in border-t border-border pt-7" style={{ ['--i' as string]: i }}>
      <h3 className="font-display text-[clamp(1.35rem,1.1rem+0.9vw,1.8rem)]">{title}</h3>
      <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{body}</p>
      <p className="mt-4 flex gap-3 text-[15px] leading-relaxed">
        <ArrowRight className="mt-1 size-4 shrink-0 text-brand" />
        <span>{action}</span>
      </p>
    </li>
  )
}

export default function BenchmarksPage() {
  const [data, setData] = useState<Benchmark | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [show, setShow] = useState<{ id: string; nonce: number } | null>(null)
  const methodRef = useReveal<HTMLElement>()

  useEffect(() => {
    getBenchmark().then(setData).catch((e) => setError(e.message))
  }, [])

  const c = data?.configs
  const prod = data && c ? c[data.production_config] : null
  const hyb = c?.hybrid
  const mh = data?.answers_compare?.by_type.find((t) => t.type === 'multi_hop')
  const bug = c?.hyde_rerank_hyde
  const dense = c?.dense
  const bm25 = c?.bm25
  const pct = (v: number) => `${Math.round(v * 100)}%`
  // " (Δ +0.27, 95% CI +0.15 to +0.42)" for a Hit@1 comparison, if the benchmark has it
  const ci = (a: string, b: string) => {
    const c = data?.comparisons?.find((x) => x.a === a && x.b === b && x.metric === 'hit@1')
    return c ? ` (95% CI for the gap: ${signed(c.lo)} to ${signed(c.hi)})` : ''
  }

  return (
    <Page>
      {error && (
        <Blank>
          <FlaskConical className="mx-auto size-6 text-muted-foreground" />
          <p className="mt-3 font-display text-2xl">The results aren’t available</p>
          <p className="mt-2 text-[15px] text-muted-foreground">{error}. Make sure the backend is running.</p>
        </Blank>
      )}

      {!data && !error && (
        <div className="grid gap-16 lg:grid-cols-2" aria-busy="true">
          <div className="h-80 animate-pulse rounded-3xl border-[1.5px] border-dashed border-border" />
          <div className="grid grid-cols-8 gap-3">
            {Array.from({ length: 48 }, (_, i) => (
              <span key={i} className="aspect-[1/1.3] animate-pulse rounded border border-dashed border-border" style={{ animationDelay: `${i * 20}ms` }} />
            ))}
          </div>
        </div>
      )}

      {data && prod && hyb && (
        <>
          <div id="field">
            <Field data={data} onQuestion={(id) => setShow({ id, nonce: Date.now() })} />
          </div>
          <div className="h-16" />
          <Spy />

          <Chapter id="finding" title={'Finding\nthe right *line*'}>
            <ol className="mt-10 grid gap-x-16 gap-y-12 md:grid-cols-2">
              <Finding
                i={0}
                title="Hybrid search beats vector search; against BM25 it's suggestive"
                body={
                  <>
                    Hit@1 {fmt2(hyb['hit@1'])} vs {fmt2(dense!['hit@1'])} for vectors only{ci('hybrid', 'dense')} and {fmt2(bm25!['hit@1'])} for keywords
                    only{ci('hybrid', 'bm25')}. The gain over BM25 doesn't clear a significance test on {data.n_questions} questions.
                  </>
                }
                action="Kept dense + BM25 with Reciprocal Rank Fusion: never worse here, and it covers paraphrases BM25 misses."
              />
              <Finding
                i={1}
                title="The reranker is the biggest single gain"
                body={<>The right passage ranks first {pct(prod['hit@1'])} of the time instead of {pct(hyb['hit@1'])}{ci(data.production_config, 'hybrid')}, the largest effect in the study. It costs about {fmtMs(prod.latency_ms_p50 - hyb.latency_ms_p50)} per query on CPU.</>}
                action="Kept the cross-encoder; worth the latency for cited answers."
              />
              {bug && (
                <Finding
                  i={2}
                  title="Reranking on the HyDE draft was hurting answers"
                  body={<>Chat reranked passages against the model’s hypothetical answer instead of the user’s question. That cut Hit@1 from {pct(prod['hit@1'])} to {pct(bug['hit@1'])}{ci('hyde_rerank_hyde', data.production_config)}, a significant drop. With the question as the rerank query, HyDE adds nothing measurable here.</>}
                  action="Fixed: rerank always uses the user’s question. HyDE is now off by default, saving one LLM call per question."
                />
              )}
              <Finding
                i={3}
                title="Multi-hop questions are the weak spot"
                body={<>When the answer needs two passages, reranking favours the single best one. Multi-hop recall drops from {fmt2(hyb.by_type.multi_hop?.['recall@5'] ?? 0)} to {fmt2(prod.by_type.multi_hop?.['recall@5'] ?? 0)}.</>}
                action={
                  mh
                    ? `Built: the agent splits multi-part questions and retrieves for each part. Multi-hop answers went from ${Math.round(mh.rag * 100)}% to ${Math.round(mh.agent * 100)}% correct${mh.significant ? '' : ' (within noise)'}.`
                    : 'Next: an agent that splits multi-part questions and retrieves for each part.'
                }
              />
            </ol>
            <div className="mt-16 border-t border-border">
              <AblationChart data={data} />
              <SignificanceChart data={data} />
              <TradeoffScatter data={data} />
              <SensitivityCard data={data} />
              <TypeHeatmap data={data} />
            </div>
          </Chapter>

          <Chapter id="answering" title={'Writing\nthe *answer*'}>
            <AnswerQuality data={data} />
            <AgentVsRag data={data} />
          </Chapter>

          <Chapter id="speaking" title={'Out loud,\nand in *Hindi*'}>
            <FeatureEvals data={data} />
          </Chapter>

          <Chapter id="life" title={'Out in\nthe *world*'}>
            <UserFeedback />
            <LiveEval />
          </Chapter>

          <section id="questions" className="scroll-mt-16 pt-28">
            <QuestionExplorer data={data} show={show} />
          </section>

          {/* How it was measured */}
          <section id="method" ref={methodRef} className="reveal counter mt-28 grid scroll-mt-16 gap-x-16 gap-y-10 rounded-[28px] bg-background p-7 text-foreground sm:p-12 lg:grid-cols-2">
            <div>
              <h2 className="font-display text-[clamp(1.7rem,1.2rem+1.6vw,2.6rem)]">How it’s <span className="accent-word">measured</span></h2>
              <ul className="mt-6 space-y-4 text-[15px] leading-relaxed text-muted-foreground">
                <li>
                  <span className="text-foreground">Relevance by evidence, not chunk IDs.</span> Each question carries an exact quote from its source. A passage
                  counts as relevant if it contains that quote, so results stay valid when chunking changes.
                </li>
                <li>
                  <span className="text-foreground">Same pipeline as the app.</span> Indexes are built by the app’s own ingestion (chunks{' '}
                  {data.chunk_size}/{data.chunk_overlap}) and retrieval runs with top_k={data.top_k}.
                </li>
                <li>
                  <span className="text-foreground">Questions.</span> Drafted by an LLM from real pages, kept only if their quote is found verbatim, then
                  reviewed. Multi-hop and unanswerable questions are hand-written.
                </li>
                <li>
                  <span className="text-foreground">Guarded in CI.</span> Every push re-runs the benchmark and fails the build if quality drops.
                </li>
              </ul>
            </div>
            <div>
              <p className="text-[17px] font-medium">What it was asked about</p>
              <ul className="mt-4 divide-y divide-border border-y border-border">
                {data.corpus.map((d) => (
                  <li key={d.file} className="flex items-center gap-3 py-3 text-[15px]">
                    <FileText className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{d.file}</span>
                    <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">
                      {d.pages} {d.pages === 1 ? 'page' : 'pages'}, {d.questions} questions
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">NIST publications are US Government works (public domain). Northwind is a fictional report.</p>
              <pre className="mt-4 overflow-x-auto rounded-lg border border-border bg-surface px-3 py-2.5 font-mono text-[12px] text-foreground scrollbar-thin">
                python -m evals.benchmark.run --write
              </pre>
              <a href={REPO} target="_blank" rel="noopener noreferrer" className={cn(btn.secondary, 'mt-4')}>
                <GithubIcon className="size-4" /> Run it yourself
              </a>
            </div>
          </section>
        </>
      )}
    </Page>
  )
}
