'use client'

import { useEffect, useRef, useState } from 'react'
import { Binary, Blend, Database, FileText, Layers, ListOrdered, MessageCircleQuestion, Quote, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Step {
  id: string
  n: string
  title: string
  short: string
  detail: string
  tech: string
  lane: 'index' | 'query' | 'out'
  x: number
  y: number
  icon: typeof FileText
}

/** The real backend pipeline, in order. x/y are node centres in the SVG viewBox. */
const STEPS: Step[] = [
  { id: 'doc', n: '01', title: 'Document', short: 'PDF · DOCX · TXT', lane: 'index', x: 105, y: 62, icon: FileText, tech: 'PyMuPDF · python-docx', detail: 'Text is extracted page by page, so every passage keeps its real page number for citations.' },
  { id: 'chunk', n: '02', title: 'Chunk', short: 'with overlap', lane: 'index', x: 315, y: 62, icon: Layers, tech: 'Recursive splitter', detail: 'Split into overlapping passages. Size and overlap are set in Settings: smaller is more precise, larger keeps more context.' },
  { id: 'embed', n: '03', title: 'Embed', short: '384-dim vectors', lane: 'index', x: 525, y: 62, icon: Binary, tech: 'all-MiniLM-L6-v2', detail: 'Each passage becomes a vector that captures its meaning, so it can be found by what it says, not only the words it uses.' },
  { id: 'index', n: '04', title: 'Index', short: 'vectors + keywords', lane: 'index', x: 735, y: 62, icon: Database, tech: 'FAISS · BM25', detail: 'Vectors go into a per-document FAISS index. The same passages feed a BM25 keyword index for exact names and figures.' },
  { id: 'question', n: '05', title: 'Question', short: 'plain language', lane: 'query', x: 105, y: 262, icon: MessageCircleQuestion, tech: 'Chat session', detail: 'You ask in plain language. Follow-ups keep the conversation’s context.' },
  { id: 'hyde', n: '06', title: 'HyDE rewrite', short: 'hypothetical answer', lane: 'query', x: 315, y: 262, icon: Sparkles, tech: 'Groq · gpt-oss-20b', detail: 'The model drafts a hypothetical answer and that draft is embedded instead of the bare question. It lands closer to real answer passages.' },
  { id: 'hybrid', n: '07', title: 'Hybrid search', short: 'dense + BM25 → RRF', lane: 'query', x: 525, y: 262, icon: Blend, tech: 'FAISS · BM25 · RRF', detail: 'Meaning search and keyword search run side by side against the index; Reciprocal Rank Fusion merges the two rankings.' },
  { id: 'rerank', n: '08', title: 'Rerank', short: 'cross-encoder', lane: 'query', x: 735, y: 262, icon: ListOrdered, tech: 'FlashRank · MiniLM-L-12', detail: 'A cross-encoder reads the question with each candidate and re-scores them. Only the strongest passages go forward.' },
  { id: 'answer', n: '09', title: 'Cited answer', short: 'streamed, with sources', lane: 'out', x: 940, y: 162, icon: Quote, tech: 'Groq · streaming', detail: 'Written only from those passages and streamed live. Each claim carries a numbered citation you can open and check.' },
]

const W = 172
const H = 58
const byId = Object.fromEntries(STEPS.map((s) => [s.id, s]))

const EDGES: [string, string][] = [
  ['doc', 'chunk'],
  ['chunk', 'embed'],
  ['embed', 'index'],
  ['index', 'hybrid'],
  ['question', 'hyde'],
  ['hyde', 'hybrid'],
  ['hybrid', 'rerank'],
  ['rerank', 'answer'],
]

function edgePath(fromId: string, toId: string) {
  const a = byId[fromId]
  const b = byId[toId]
  if (fromId === 'index') {
    // The index feeds the search below it.
    const s = { x: a.x - 24, y: a.y + H / 2 }
    const e = { x: b.x + 24, y: b.y - H / 2 }
    return `M ${s.x} ${s.y} C ${s.x} ${s.y + 80}, ${e.x} ${e.y - 80}, ${e.x} ${e.y}`
  }
  const s = { x: a.x + W / 2, y: a.y }
  const e = { x: b.x - W / 2, y: b.y }
  if (s.y === e.y) return `M ${s.x} ${s.y} L ${e.x} ${e.y}`
  const mx = (s.x + e.x) / 2
  return `M ${s.x} ${s.y} C ${mx} ${s.y}, ${mx} ${e.y}, ${e.x} ${e.y}`
}

export function PipelineDiagram({ className }: { className?: string }) {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const [inView, setInView] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.25 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (paused || !inView) return
    const t = setInterval(() => setActive((a) => (a + 1) % STEPS.length), 2600)
    return () => clearInterval(t)
  }, [paused, inView])

  const step = STEPS[active]
  const select = (i: number) => {
    setPaused(true)
    setActive(i)
  }
  // Edges into or out of the active node are "live".
  const liveEdge = (f: string, t: string) => f === step.id || t === step.id

  return (
    <div ref={ref} className={cn('relative', className)} onMouseLeave={() => setPaused(false)}>
      {/* Desktop / tablet: the flow */}
      <div className="hidden md:block">
        <svg viewBox="0 0 1040 330" className="h-auto w-full overflow-visible" role="img" aria-label="DocuMind’s retrieval pipeline">
          <text x="19" y="16" className="fill-muted-foreground font-mono" fontSize="10.5" letterSpacing="0.8">
            ONCE PER DOCUMENT · INDEXING
          </text>
          <text x="19" y="324" className="fill-muted-foreground font-mono" fontSize="10.5" letterSpacing="0.8">
            EVERY QUESTION · RETRIEVAL
          </text>

          {EDGES.map(([f, t], i) => {
            const d = edgePath(f, t)
            const live = liveEdge(f, t)
            return (
              <g key={`${f}-${t}`}>
                <path d={d} fill="none" stroke="var(--border)" strokeWidth="1.25" />
                <path
                  d={d}
                  fill="none"
                  stroke="var(--ink)"
                  strokeWidth="1.25"
                  strokeOpacity={live ? 0.75 : 0}
                  style={{ transition: 'stroke-opacity 400ms' }}
                />
                {/* ambient pulse on every edge, stronger on live ones */}
                <circle r={live ? 3 : 2} fill={live ? 'var(--brand)' : 'var(--muted-foreground)'} opacity={live ? 1 : 0.35}>
                  <animateMotion dur={live ? '1.6s' : '3.2s'} repeatCount="indefinite" begin={`${i * 0.4}s`} path={d} keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.4 0 0.2 1" />
                </circle>
              </g>
            )
          })}

          {STEPS.map((s, i) => {
            const isActive = i === active
            const Icon = s.icon
            const isAnswer = s.id === 'answer'
            return (
              <g
                key={s.id}
                transform={`translate(${s.x - W / 2}, ${s.y - H / 2})`}
                className="cursor-pointer outline-none"
                onMouseEnter={() => select(i)}
                onClick={() => select(i)}
                onFocus={() => select(i)}
                tabIndex={0}
                role="button"
                aria-label={`${s.n} ${s.title}: ${s.short}`}
              >
                <rect
                  width={W}
                  height={H}
                  rx="10"
                  fill={isAnswer ? 'var(--evidence-soft)' : 'var(--card)'}
                  stroke={isActive ? 'var(--ink)' : 'var(--border)'}
                  strokeOpacity={isActive ? 0.7 : 1}
                  strokeWidth={isActive ? 1.5 : 1}
                  style={{ transition: 'stroke 300ms, stroke-width 300ms', filter: isActive ? 'drop-shadow(0 6px 14px oklch(0 0 0 / 0.12))' : undefined }}
                />
                {/* Highlighter stripe marks the output node, without sitting behind any text. */}
                {isAnswer && <rect x="0" y="9" width="3" height={H - 18} rx="1.5" fill="var(--evidence)" />}
                <foreignObject x="13" y="19" width="20" height="20">
                  <Icon style={{ width: 18, height: 18 }} className={isActive ? 'text-foreground' : 'text-muted-foreground'} strokeWidth={1.75} />
                </foreignObject>
                <text x="42" y="25" fontSize="10" className={cn('font-mono', isActive ? 'fill-brand' : 'fill-muted-foreground')}>
                  {s.n}
                </text>
                <text x="62" y="25.5" fontSize="13" fontWeight={500} className="fill-foreground">
                  {s.title}
                </text>
                <text x="42" y="42" fontSize="11" className={isAnswer ? 'fill-foreground/75' : 'fill-muted-foreground'}>
                  {s.short}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {/* Mobile: two lanes */}
      <div className="space-y-5 md:hidden">
        {(['index', 'query'] as const).map((lane) => (
          <div key={lane}>
            <p className="label-mono mb-2">{lane === 'index' ? 'Once per document' : 'Every question'}</p>
            <ol className="relative space-y-1.5 border-l border-border pl-4">
              {STEPS.map((s, i) =>
                s.lane === lane || (lane === 'query' && s.lane === 'out') ? (
                  <li key={s.id}>
                    <button
                      onClick={() => select(i)}
                      className={cn(
                        'relative flex w-full items-center gap-3 rounded-lg border bg-card px-3 py-2 text-left transition-colors',
                        i === active ? 'border-ink/50' : 'border-border',
                      )}
                    >
                      <span className={cn('absolute -left-[21px] size-2 rounded-full border border-card', i === active ? 'bg-brand' : 'bg-border')} />
                      <span className={cn('font-mono text-[10px]', i === active ? 'text-brand' : 'text-muted-foreground')}>{s.n}</span>
                      <span className="text-[13px] font-medium">{s.title}</span>
                      <span className="ml-auto truncate text-xs text-muted-foreground">{s.short}</span>
                    </button>
                  </li>
                ) : null,
              )}
            </ol>
          </div>
        ))}
      </div>

      {/* What the highlighted step does */}
      <div className="mt-6 grid gap-x-8 gap-y-2 border-t border-border pt-5 md:grid-cols-[190px_1fr_auto]" aria-live="polite">
        <p key={`t-${step.id}`} className="flex items-baseline gap-2 animate-in fade-in-0 duration-300">
          <span className="font-mono text-xs text-brand">{step.n}</span>
          <span className="text-sm font-medium">{step.title}</span>
        </p>
        <p key={`d-${step.id}`} className="text-sm leading-relaxed text-muted-foreground animate-in fade-in-0 slide-in-from-bottom-1 duration-300">
          {step.detail}
        </p>
        <p key={`x-${step.id}`} className="font-mono text-[11px] text-muted-foreground animate-in fade-in-0 duration-300 md:text-right">
          {step.tech}
        </p>
      </div>
      <div className="mt-4 flex gap-1" aria-hidden="true">
        {STEPS.map((s, i) => (
          <span key={s.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-border">
            <span
              className={cn(
                'block h-full bg-ink transition-[width] ease-linear',
                i < active ? 'w-full duration-300' : i === active ? (!paused && inView ? 'w-full duration-[2600ms]' : 'w-full duration-300') : 'w-0 duration-0',
              )}
            />
          </span>
        ))}
      </div>
    </div>
  )
}
