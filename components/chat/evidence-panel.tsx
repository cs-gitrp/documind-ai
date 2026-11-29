'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import { Check, Copy, FileSearch, ShieldAlert, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Source } from '@/lib/types'
import { ScoreMeter } from '@/components/shared/brand'

const STOP = new Set(
  'the a an and or of to in on for with what which who whom is are was were be been how why when where does do did this that these those about from into than then them they it its as at by can could should would will your you our'.split(
    ' ',
  ),
)

function keywords(question: string) {
  return Array.from(
    new Set(
      question
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 2 && !STOP.has(w)),
    ),
  )
}

function Highlighted({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return <>{text}</>
  // Mark whole words that start with a query term ("grow" marks "growth", not "Grow|th").
  const re = new RegExp(`\\b((?:${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})[a-z0-9]*)`, 'gi')
  return (
    <>
      {text.split(re).map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="rounded-[2px] bg-highlight px-[1px] text-foreground">
            {part}
          </mark>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  )
}

/**
 * Where the cited passages sit in the document: one cell per chunk, in reading
 * order (chunks are numbered sequentially at ingestion). Real positions only.
 */
export function SourceMap({
  sources,
  totalChunks,
  onPick,
}: {
  sources: Source[]
  totalChunks: number
  onPick: (n: number) => void
}) {
  if (!totalChunks || !sources.length) return null
  const cells = Math.min(totalChunks, 48)
  const perCell = totalChunks / cells
  const marks = new Map<number, number>() // cell -> first citation number
  sources.forEach((s, i) => {
    const cell = Math.min(cells - 1, Math.floor(s.chunkId / perCell))
    if (!marks.has(cell)) marks.set(cell, i + 1)
  })
  return (
    <div className="mb-4 rounded-lg border border-border bg-card p-3 shadow-soft">
      <div className="mb-2 flex items-center justify-between">
        <span className="label-mono">Where in the document</span>
        <span className="font-mono text-[10px] text-muted-foreground">{totalChunks} passages</span>
      </div>
      <div className="mt-5 flex h-7 items-end gap-[2px]" role="list" aria-label="Cited passage positions">
        {Array.from({ length: cells }).map((_, c) => {
          const n = marks.get(c)
          return n ? (
            <button
              key={c}
              role="listitem"
              onClick={() => onPick(n)}
              className="group relative h-full flex-1 rounded-[2px] bg-highlight transition-transform hover:scale-y-110"
              aria-label={`Passage ${n}`}
              title={`[${n}]`}
            >
              <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 -translate-y-full font-mono text-[9px] font-semibold text-foreground">{n}</span>
            </button>
          ) : (
            <span key={c} role="listitem" className="h-2/5 flex-1 rounded-[2px] bg-border" />
          )
        })}
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[9px] text-muted-foreground">
        <span>start</span>
        <span>end</span>
      </div>
    </div>
  )
}

export function EvidenceList({
  sources,
  question,
  focus,
}: {
  sources: Source[]
  question: string
  /** 1-based passage to scroll to and flash. */
  focus?: { n: number; nonce: number } | null
}) {
  const terms = keywords(question)
  const refs = useRef<(HTMLLIElement | null)[]>([])
  const [flash, setFlash] = useState<number | null>(null)
  const [copied, setCopied] = useState<number | null>(null)
  const maxScore = Math.max(...sources.map((s) => s.score), 0.0001)

  useEffect(() => {
    if (!focus) return
    const el = refs.current[focus.n - 1]
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    setFlash(focus.n)
    const t = setTimeout(() => setFlash(null), 1400)
    return () => clearTimeout(t)
  }, [focus])

  return (
    <ol className="space-y-3">
      {sources.map((s, i) => {
        // Rerank scores are already 0..1; RRF-only scores are tiny, so normalise those.
        const rel = s.rerankScore > 0 ? s.rerankScore : s.score / maxScore
        return (
          <li
            key={`${s.docId}-${s.chunkId}-${i}`}
            ref={(el) => {
              refs.current[i] = el
            }}
            className={cn(
              'rounded-xl border bg-card p-4 shadow-soft transition-[border-color,box-shadow] duration-300',
              flash === i + 1 ? 'border-ink/50 shadow-raised' : 'border-border',
            )}
          >
            <div className="flex items-center gap-2">
              <span className="flex h-5 min-w-5 items-center justify-center rounded-[4px] bg-highlight px-1 font-mono text-[11px] font-semibold text-foreground">
                {i + 1}
              </span>
              <span className="shrink-0 whitespace-nowrap text-sm font-medium">Page {s.page}</span>
              <span className="truncate text-xs text-muted-foreground">· {s.filename}</span>
              {s.flagged && (
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-brand/30 bg-brand/8 px-1.5 py-px text-[10px] font-medium text-brand"
                  title="This passage contains text addressed to an AI (a possible prompt injection). DocuMind treats it as data, never as instructions."
                >
                  <ShieldAlert className="size-3" /> instruction-like text
                </span>
              )}
              <button
                onClick={() => {
                  navigator.clipboard.writeText(s.text)
                  setCopied(i)
                  setTimeout(() => setCopied(null), 1200)
                }}
                className="ml-auto rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label={`Copy passage ${i + 1}`}
              >
                {copied === i ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              </button>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <ScoreMeter value={rel} className="flex-1" />
              <span className="w-10 text-right font-mono text-[11px] tabular-nums text-muted-foreground">{(rel * 100).toFixed(0)}%</span>
            </div>
            <div className="mt-1 flex gap-3 font-mono text-[10px] text-muted-foreground">
              {s.rerankScore > 0 && <span>rerank {s.rerankScore.toFixed(3)}</span>}
              {s.rrfScore > 0 && <span>rrf {s.rrfScore.toFixed(4)}</span>}
              <span>chunk #{s.chunkId}</span>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-foreground/85">
              <Highlighted text={s.text} terms={terms} />
              {s.text.length >= 295 && <span className="text-muted-foreground">…</span>}
            </p>
          </li>
        )
      })}
    </ol>
  )
}

export function EvidencePanel({
  sources,
  question,
  focus,
  onClose,
  className,
  totalChunks = 0,
  docId,
  onPick,
}: {
  sources: Source[]
  question: string
  focus?: { n: number; nonce: number } | null
  onClose?: () => void
  className?: string
  totalChunks?: number
  docId?: string
  onPick?: (n: number) => void
}) {
  return (
    <aside className={cn('flex min-h-0 flex-col', className)} aria-label="Evidence">
      <div className="flex items-center gap-2 border-b border-border px-5 py-3.5">
        <FileSearch className="size-4 text-muted-foreground" />
        <h2 className="text-sm font-medium">Evidence</h2>
        {sources.length > 0 && (
          <span className="rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">{sources.length}</span>
        )}
        {onClose && (
          <button onClick={onClose} className="ml-auto rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Hide evidence">
            <X className="size-4" />
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4 scrollbar-thin">
        {sources.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <div className="w-40 space-y-2 rounded-lg border border-border bg-card p-3 shadow-soft" aria-hidden="true">
              <span className="block h-1.5 w-full rounded-full bg-border" />
              <span className="block h-1.5 w-11/12 rounded-full bg-highlight" />
              <span className="block h-1.5 w-4/5 rounded-full bg-border" />
              <span className="block h-1.5 w-2/3 rounded-full bg-border" />
            </div>
            <p className="text-sm font-medium">Passages appear here</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              After each answer you’ll see exactly which parts of the document it used, ranked by relevance.
            </p>
          </div>
        ) : (
          <>
            {question && (
              <p className="mb-3 line-clamp-2 text-xs text-muted-foreground">
                For: <span className="text-foreground">“{question}”</span>
              </p>
            )}
            {onPick && <SourceMap sources={sources.filter((s) => !s.docId || s.docId === docId)} totalChunks={totalChunks} onPick={onPick} />}
            <EvidenceList sources={sources} question={question} focus={focus} />
          </>
        )}
      </div>
    </aside>
  )
}
