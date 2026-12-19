'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, FileText, FlaskConical } from 'lucide-react'
import { GithubIcon, PageHeader } from '@/components/shared/brand'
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
import { CONFIG_META, fmt2, fmtMs, getBenchmark, signed, type Benchmark } from '@/lib/benchmark'
import { useReveal } from '@/lib/motion'

const REPO = 'https://github.com/cs-gitrp/documind-backend/tree/main/evals/benchmark'

function Stat({ label, value, delta, note }: { label: string; value: string; delta?: string; note: string }) {
  return (
    <div className="bg-card px-5 py-5">
      <p className="label-mono">{label}</p>
      <p className="mt-2.5 flex items-baseline gap-2">
        <span className="text-4xl font-semibold tracking-[-0.03em]">{value}</span>
        {delta && <span className="font-mono text-xs text-success">{delta}</span>}
      </p>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{note}</p>
    </div>
  )
}

function Finding({ n, title, body, action }: { n: string; title: string; body: React.ReactNode; action: string }) {
  return (
    <li className="grid gap-x-6 gap-y-2 border-t border-border py-5 first:border-t-0 md:grid-cols-[2.5rem_1fr_1fr]">
      <span className="font-mono text-xs text-brand">{n}</span>
      <div>
        <p className="font-medium">{title}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
      </div>
      <p className="flex gap-2 text-sm leading-relaxed">
        <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
        <span>{action}</span>
      </p>
    </li>
  )
}

export default function BenchmarksPage() {
  const [data, setData] = useState<Benchmark | null>(null)
  const [error, setError] = useState<string | null>(null)
  const findingsRef = useReveal<HTMLElement>()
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
  const totalChunks = data?.corpus.reduce((s, d) => s + d.chunks, 0) ?? 0
  const pct = (v: number) => `${Math.round(v * 100)}%`
  // " (Δ +0.27, 95% CI +0.15 to +0.42)" for a Hit@1 comparison, if the benchmark has it
  const ci = (a: string, b: string) => {
    const c = data?.comparisons?.find((x) => x.a === a && x.b === b && x.metric === 'hit@1')
    return c ? ` (95% CI for the gap: ${signed(c.lo)} to ${signed(c.hi)})` : ''
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-10 px-5 py-10 sm:px-8 lg:py-14">
      <PageHeader
        eyebrow="Benchmarks"
        title="How well does it *retrieve?*"
        description="An ablation study of the retrieval pipeline on a fixed, public benchmark: what each stage adds, what it costs, and where it still fails."
        actions={
          <a href={REPO} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm shadow-soft transition hover:bg-surface">
            <GithubIcon className="size-3.5" /> Reproduce it
          </a>
        }
      />

      {error && (
        <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center">
          <FlaskConical className="mx-auto size-5 text-muted-foreground" />
          <p className="mt-3 font-medium">Benchmark results aren’t available</p>
          <p className="mt-1 text-sm text-muted-foreground">{error}. Make sure the backend is running.</p>
        </div>
      )}

      {!data && !error && (
        <div className="space-y-4" aria-busy="true">
          <div className="h-36 animate-pulse rounded-xl bg-muted" />
          <div className="h-80 animate-pulse rounded-xl bg-muted" />
        </div>
      )}

      {data && prod && hyb && (
        <>
          {/* Headline numbers for what production runs */}
          <section>
            <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Top passage correct" value={pct(prod['hit@1'])} delta={`+${Math.round((prod['hit@1'] - hyb['hit@1']) * 100)} pts`} note="Hit@1: the first passage holds the evidence. Delta vs hybrid search without reranking." />
              <Stat label="Mean reciprocal rank" value={fmt2(prod['mrr@5'])} delta={`+${fmt2(prod['mrr@5'] - hyb['mrr@5'])}`} note="1.0 would mean the evidence is always ranked first." />
              <Stat label="Evidence in top 5" value={pct(prod['hit@5'])} delta={`+${Math.round((prod['hit@5'] - hyb['hit@5']) * 100)} pts`} note="Hit@5: what the answer model actually gets to read." />
              <Stat label="Benchmark" value={`${data.n_questions + data.n_unanswerable}`} note={`questions (${data.n_unanswerable} unanswerable) over ${data.corpus.length} documents, ${totalChunks} passages.`} />
            </div>
            <p className="mt-2.5 text-xs text-muted-foreground">
              Production configuration: <span className="text-foreground">{CONFIG_META[data.production_config]?.detail}</span>. Retrieval latency {fmtMs(prod.latency_ms_p50)} (p50, CPU).
            </p>
          </section>

          {/* What we learned, and what changed because of it */}
          <section ref={findingsRef} className="reveal rounded-xl border border-border bg-card px-5 shadow-soft sm:px-6">
            <p className="label-mono pt-5">Findings</p>
            <ol>
              <Finding
                n="01"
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
                n="02"
                title="The reranker is the biggest single gain"
                body={<>The right passage ranks first {pct(prod['hit@1'])} of the time instead of {pct(hyb['hit@1'])}{ci(data.production_config, 'hybrid')}, the largest effect in the study. It costs about {fmtMs(prod.latency_ms_p50 - hyb.latency_ms_p50)} per query on CPU.</>}
                action="Kept the cross-encoder; worth the latency for cited answers."
              />
              {bug && (
                <Finding
                  n="03"
                  title="Reranking on the HyDE draft was hurting answers"
                  body={<>Chat reranked passages against the model’s hypothetical answer instead of the user’s question. That cut Hit@1 from {pct(prod['hit@1'])} to {pct(bug['hit@1'])}{ci('hyde_rerank_hyde', data.production_config)}, a significant drop. With the question as the rerank query, HyDE adds nothing measurable here.</>}
                  action="Fixed: rerank always uses the user’s question. HyDE is now off by default, saving one LLM call per question."
                />
              )}
              <Finding
                n="04"
                title="Multi-hop questions are the weak spot"
                body={<>When the answer needs two passages, reranking favours the single best one. Multi-hop recall drops from {fmt2(hyb.by_type.multi_hop?.['recall@5'] ?? 0)} to {fmt2(prod.by_type.multi_hop?.['recall@5'] ?? 0)}.</>}
                action={
                  mh
                    ? `Built: the agent splits multi-part questions and retrieves for each part. Multi-hop answers went from ${Math.round(mh.rag * 100)}% to ${Math.round(mh.agent * 100)}% correct${mh.significant ? '' : ' (within noise)'}.`
                    : 'Next: an agent that splits multi-part questions and retrieves for each part.'
                }
              />
            </ol>
          </section>

          <UserFeedback />
          <LiveEval />
          <FeatureEvals data={data} />
          <AblationChart data={data} />
          <SignificanceChart data={data} />
          <AnswerQuality data={data} />
          <AgentVsRag data={data} />
          <TradeoffScatter data={data} />
          <SensitivityCard data={data} />
          <TypeHeatmap data={data} />
          <QuestionExplorer data={data} />

          {/* How it was measured */}
          <section ref={methodRef} className="reveal grid gap-8 rounded-xl border border-border bg-card p-5 shadow-soft sm:p-6 lg:grid-cols-[1fr_1.2fr]">
            <div>
              <p className="label-mono">Method</p>
              <ul className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground">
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
              <p className="label-mono">Corpus</p>
              <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
                {data.corpus.map((d) => (
                  <li key={d.file} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                    <FileText className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{d.file}</span>
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                      {d.pages}p · {d.chunks} passages · {d.questions} q
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">NIST publications are US Government works (public domain). Northwind is a fictional report.</p>
              <pre className="mt-4 overflow-x-auto rounded-lg border border-border bg-surface px-3 py-2.5 font-mono text-[12px] text-foreground scrollbar-thin">
                python -m evals.benchmark.run --write
              </pre>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
