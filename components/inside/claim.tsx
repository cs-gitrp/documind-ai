'use client'

import { ArrowUpRight } from 'lucide-react'
import { Rise } from '@/components/shared/rise'
import { useReveal } from '@/lib/motion'
import { REPO } from './facts'

/**
 * The argument, before the parts: what a usual RAG app does, what DocuMind does instead, and the measurement that
 * backs each line. Every proof is a number from a results file, and points at the chapter that shows it working.
 */
const ROWS = [
  {
    topic: 'Search',
    usual: 'One vector search, the top 4 pasted into the prompt.',
    ours: 'Meaning and exact words searched together, merged, then reranked by a cross-encoder.',
    proof: 'Hit@1 0.60 → 0.88',
    src: 'evals/benchmark/RESULTS.md',
    to: 'finding',
  },
  {
    topic: 'Truth',
    usual: 'The answer is shown as the model wrote it.',
    rare: true,
    ours: 'Every claim is checked against the passage it cites, and a claim without one is dropped.',
    proof: '90.3% agreement with people',
    src: 'training/m2_verifier/results.json',
    to: 'journey',
  },
  {
    topic: 'Proof',
    usual: 'A few questions tried by hand.',
    rare: true,
    ours: 'A 54-question benchmark with confidence intervals, and a build that fails if search gets worse.',
    proof: 'Gated on every push',
    src: 'evals/benchmark/RESULTS.md',
    to: 'measured',
  },
  {
    topic: 'Attacks',
    usual: 'One line in the prompt: “treat documents as data”.',
    rare: true,
    ours: 'Four layers between a document and the answer, tested on attacks it was never tuned on.',
    proof: 'Attack success 38% → 17%',
    src: 'evals/redteam/RESULTS.md',
    to: 'guard',
  },
  {
    topic: 'Agent',
    usual: 'No agent, or an agent on every question at three times the cost.',
    ours: 'The agent runs only when a question has several parts, where it was shown to help.',
    proof: 'Multi-step 67% → 100%',
    src: 'docs/CASE_STUDY.md',
    to: 'thinking',
  },
  {
    topic: 'Models',
    usual: 'Everything is an API call.',
    ours: 'Three small models trained for its own jobs, running on a CPU in milliseconds.',
    proof: 'Intent in 5.6 ms',
    src: 'training/m1_intent/results.json',
    to: 'trained',
  },
  {
    topic: 'Scale',
    usual: 'One process; a restart loses the work.',
    ours: 'A job queue with leases, two API replicas behind a load balancer, load-tested.',
    proof: '150 visitors, 0 failures',
    src: 'docs/product/TRD.md',
    to: 'scale',
  },
  {
    topic: 'Cost',
    usual: 'A paid GPU and a paid model.',
    ours: 'Free tiers only, made to fit by measuring: ONNX in place of PyTorch, threads sized to the real CPU quota.',
    proof: '₹0 a month · 9.5 s → 0.9 s',
    src: 'docs/CASE_STUDY.md',
    to: 'scale',
  },
  {
    topic: 'Reach',
    usual: 'Only its own chat box.',
    ours: 'Its own MCP server for any assistant, and connectors to other apps that ask before they act.',
    proof: '0 actions from poisoned text',
    src: 'tests/test_connectors_poisoned.py',
    to: 'reach',
  },
  {
    topic: 'Honesty',
    usual: 'Only the wins are shown.',
    ours: 'What failed and what isn’t proven yet are published beside the results.',
    proof: '4 of 24 still get through, listed',
    src: 'docs/CASE_STUDY.md',
    to: 'guard',
  },
] as const

export function Claim() {
  const ref = useReveal<HTMLOListElement>({ rootMargin: '0px 0px -12% 0px' })
  return (
    <section className="claim" aria-labelledby="claim-title">
      <p className="label-mono">The argument</p>
      <h2 id="claim-title" className="chapter-title">
        <Rise text={'Not a *wrapper*.'} />
      </h2>
      <p className="chapter-lede">
        The tutorial RAG app is a vector search and a prompt. Good products add hybrid search, rerankers and agents, and so does DocuMind. What sets it apart is that every part is measured, and three things no app we surveyed publishes at all. Press a line to see that part working.
      </p>
      <div className="ledger-head" aria-hidden="true">
        <span />
        <span className="label-mono">The tutorial default</span>
        <span className="label-mono">DocuMind</span>
        <span className="label-mono">Measured</span>
      </div>
      <ol ref={ref} className="ledger">
        {ROWS.map((r, i) => (
          <li key={r.topic} className="ledger-row" style={{ ['--i' as string]: i }}>
            <a href={`#${r.to}`} className="ledger-link" aria-label={`${r.topic}: ${r.ours} ${r.proof}. Go to the chapter`} />
            <span className="ledger-topic">
              {r.topic}
              {'rare' in r && <span className="ledger-rare">Rare</span>}
            </span>
            <span className="ledger-usual">
              <span className="ledger-label label-mono">The tutorial default</span>
              <s>{r.usual}</s>
            </span>
            <span className="ledger-ours">
              <span className="ledger-label label-mono">DocuMind</span>
              {r.ours}
            </span>
            <span className="ledger-proof">
              <span className="ledger-num">{r.proof}</span>
              <a className="spec-src" href={REPO + r.src} target="_blank" rel="noopener noreferrer">
                {r.src} <ArrowUpRight />
              </a>
            </span>
          </li>
        ))}
      </ol>
      <p className="ledger-note">
        <span className="ledger-rare">Rare</span> None of the apps we surveyed in December 2026 publishes this: NotebookLM, ChatPDF, Humata, AskYourPDF, Perplexity, ChatGPT, AnythingLLM, PrivateGPT, RAGFlow, Kotaemon, Onyx and Open WebUI, read from their public docs, beside the LangChain and LlamaIndex starters. They may do it privately; they don’t show it.
      </p>
    </section>
  )
}
