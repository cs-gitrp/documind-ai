import { API_BASE } from './api'

export type Metric = 'hit@1' | 'hit@5' | 'mrr@5' | 'recall@5'

export interface QuestionScore {
  id: string
  type: string
  'hit@1': number
  'hit@5': number
  'mrr@5': number
  'recall@5': number
  rank: number | null
}

export interface ConfigResult {
  label: string
  'hit@1': number
  'hit@5': number
  'mrr@5': number
  'recall@5': number
  latency_ms_p50: number
  by_type: Record<string, { n: number; 'hit@5': number; 'recall@5': number }>
  per_question: QuestionScore[]
}

export interface BenchmarkQuestion {
  id: string
  doc: string
  type: string
  question: string
  answer: string
  evidence: string[]
}

export interface Comparison {
  a: string
  b: string
  metric: Metric
  mean: number
  lo: number
  hi: number
  significant: boolean
}

export interface SweepRow {
  chunk_size?: number
  chunk_overlap?: number
  chunks?: number
  rerank?: boolean
  pool?: number
  'hit@1': number
  'hit@5': number
  'mrr@5': number
  'multi_hop_recall@5'?: number | null
  latency_ms_p50: number
  vs_production?: Record<'hit@1' | 'mrr@5', Omit<Comparison, 'a' | 'b' | 'metric'>>
}

export interface JudgedClaim {
  text: string
  cited: number[]
  supported: 'yes' | 'partial' | 'no'
  supported_raw?: string
  evidence?: string
  evidence_verified?: boolean
  citation_ok?: boolean | null
}

export interface AnswerReport {
  config: string
  judge_models: string[]
  answer_models: string[]
  summary: {
    n_judged: number
    groundedness: number | null
    citation_accuracy: number | null
    citation_coverage: number | null
    correctness: number | null
    abstention_rate: number | null
    false_abstention_rate: number | null
    n_unanswerable: number
    n_answerable: number
    claims_downgraded: number
  }
  ci95: Record<string, { lo: number; hi: number }>
  details: { id: string; answer: string; claims: JudgedClaim[]; abstained: boolean | null; correct: string | null }[]
}

export interface Benchmark {
  n_questions: number
  n_unanswerable: number
  top_k: number
  chunk_size: number
  chunk_overlap: number
  production_config: string
  corpus: { file: string; pages: number; chunks: number; questions: number }[]
  configs: Record<string, ConfigResult>
  questions: BenchmarkQuestion[]
  comparisons?: Comparison[]
  sweep?: { n_questions: number; chunk_size: SweepRow[]; rerank_pool: SweepRow[] }
  answers?: AnswerReport
  answers_compare?: AnswerCompare
}

/** Agent vs single-pass RAG, paired per question (evals/benchmark/compare_answers.py). */
export interface PairedDelta {
  n: number
  rag: number
  agent: number
  delta: number
  lo: number
  hi: number
  significant: boolean
}

export interface AnswerCompare {
  pipeline: string
  judge: string[]
  n_questions: number
  metrics: (PairedDelta & { metric: string; label: string })[]
  by_type: (PairedDelta & { type: string })[]
  correctness_changes: { agent_better: string[]; agent_worse: string[] }
  unanswerable: { n: number; rag_abstained: number; agent_abstained: number }
}

/** Pipeline order: each row adds one stage to the one above (HyDE variants last). */
export const CONFIG_ORDER = ['dense', 'bm25', 'hybrid', 'hybrid_rerank', 'hyde_rerank_q', 'hyde_rerank_hyde'] as const

export const CONFIG_META: Record<string, { short: string; detail: string }> = {
  dense: { short: 'Dense', detail: 'FAISS vector search alone' },
  bm25: { short: 'BM25', detail: 'Keyword search alone' },
  hybrid: { short: 'Hybrid', detail: 'Dense + BM25, merged with Reciprocal Rank Fusion' },
  hybrid_rerank: { short: '+ Rerank', detail: 'Hybrid, then a cross-encoder re-scores the top 20' },
  hyde_rerank_q: { short: '+ HyDE', detail: 'Search with a hypothetical answer, rerank on the question' },
  hyde_rerank_hyde: { short: '+ HyDE, rerank on draft', detail: 'Search and rerank on the hypothetical answer (the old chat behaviour)' },
}

export const METRICS: { id: Metric; label: string; hint: string }[] = [
  { id: 'hit@1', label: 'Hit@1', hint: 'The top passage contains the evidence' },
  { id: 'mrr@5', label: 'MRR@5', hint: 'How high the first relevant passage ranks (1 = always first)' },
  { id: 'hit@5', label: 'Hit@5', hint: 'Any of the top 5 passages contains the evidence' },
  { id: 'recall@5', label: 'Recall@5', hint: 'Share of all evidence quotes found in the top 5 (matters for multi-hop)' },
]

export const TYPE_LABELS: Record<string, string> = {
  definition: 'Definition',
  factual: 'Factual',
  purpose: 'Purpose',
  numeric: 'Numeric',
  multi_hop: 'Multi-hop',
  unanswerable: 'Unanswerable',
}

export async function getBenchmark(): Promise<Benchmark> {
  const res = await fetch(`${API_BASE}/api/eval/benchmark`, { cache: 'no-store' })
  if (!res.ok) throw new Error(`Benchmark unavailable (${res.status})`)
  return res.json()
}

export const fmt2 = (n: number) => n.toFixed(2)
export const fmtMs = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`)

export const signed = (n: number, digits = 2) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(digits)}`

/** One measure from the eval queue's latest run (backend services/feature_evals.py, from evals/report.py). */
export interface FeatureEvalRow {
  feature: string
  variant: string | null
  measure: string
  /** k of n, with its 95% Wilson interval; absent for a plain count (`count` in `of` `unit`) */
  k?: number
  n?: number
  lo?: number
  hi?: number
  count?: number
  of?: number
  unit?: string
  models: string[]
  date: string
  code: string
  job: string
}
export interface FeatureEvalReport {
  judge: string
  rows: FeatureEvalRow[]
  /** live: read from the eval queue just now; snapshot: the copy saved with this release */
  source: 'live' | 'snapshot'
}

export async function getFeatureEvals(): Promise<FeatureEvalReport> {
  const res = await fetch(`${API_BASE}/api/eval/features`, { cache: 'no-store' })
  if (!res.ok) throw new Error(`feature evals: ${res.status}`)
  return res.json()
}
