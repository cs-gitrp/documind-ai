'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import { ChartLine, Check, ChevronDown, Copy, ExternalLink, FileSearch, Info, ScanText, ShieldAlert, Table2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWorkspace } from '@/lib/workspace'
import { isDriveUrl, isNotionUrl } from '@/lib/format'

/** m:ss (or h:mm:ss) for a moment in a video. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const [h, m, r] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`
}

/** A YouTube link that starts playing at the given second. */
export function videoAt(url: string, seconds: number): string {
  const u = new URL(url)
  u.searchParams.set('t', `${Math.floor(seconds)}s`)
  return u.toString()
}

/** A link to the original page that Chrome and Edge open scrolled to (and highlighting) the passage's first words. */
export function textFragmentUrl(url: string, passage: string): string {
  const words = passage.replace(/\s+/g, ' ').trim().split(' ').filter((w) => /\w/.test(w)).slice(0, 8)
  if (words.length < 3) return url
  return `${url.split('#')[0]}#:~:text=${encodeURIComponent(words.join(' '))}`
}
import type { CheckedClaim, Source } from '@/lib/types'
import { ScoreMeter } from '@/components/shared/brand'
import { useOpenSource } from './source-viewer'
import { useGlossaryText } from './glossary'
import { PinButton } from '@/components/notebook/pin-button'
import { CommentButton } from '@/components/collections/comments'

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

/** Passage text with the question's words marked and the document's glossary terms (U2) explained on hover. */
function Highlighted({ text, terms }: { text: string; terms: string[] }) {
  return <>{useGlossaryText(text, (part, key) => <QueryMarks key={key} text={part} terms={terms} />)}</>
}

function QueryMarks({ text, terms }: { text: string; terms: string[] }) {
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

/** Plain-language match level from the reranker score (0..1): how closely a passage fits the question. */
export function matchLevel(s: Source): { label: string; value: number; tone: string; dot: string } {
  const v = s.rerankScore
  if (v >= 0.5) return { label: 'Strong match', value: v, tone: 'border-evidence/40 bg-evidence/10 text-foreground', dot: 'bg-evidence' }
  if (v >= 0.15) return { label: 'Partial match', value: v, tone: 'border-border bg-surface-2 text-foreground/80', dot: 'bg-evidence/60' }
  return { label: 'Weak match', value: v, tone: 'border-border bg-transparent text-muted-foreground', dot: 'bg-muted-foreground/40' }
}

/** One labelled number in a passage's retrieval strip. */
function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <span className="inline-flex items-baseline gap-1" title={hint}>
      <span className="text-[9px] uppercase tracking-wider text-muted-foreground/70">{label}</span>
      <span className="tabular-nums text-foreground/75">{value}</span>
    </span>
  )
}

// English, plus the fixed Hindi / Hinglish refusals the backend asks for (services/language.py, T4).
const REFUSAL =
  /cannot find this information|doesn['’]t (say|mention|state)|does not (say|mention|state)|not (stated|mentioned) in the (provided )?document|जानकारी दिए गए दस्तावेज़ में नहीं मिली|jaankari diye gaye document mein nahi mili/i

/** Passage numbers the answer actually cites: "[2]", "【2】" / "【2†L1-L4】" (gpt-oss) or "(Chunk 2)", as markdown.tsx links them. */
export function citedNumbers(answer: string): Set<number> {
  const re = /\[(\d{1,2})\]|【(\d{1,2})(?:†[^】]*)?】|[[(]Chunks? (\d+)[\])]/gi
  return new Set(Array.from(answer.matchAll(re), (m) => Number(m[1] ?? m[2] ?? m[3])))
}

const WORD = /[\p{L}\p{N}]{3,}/gu

/**
 * The sentences inside passage `n` that the answer relies on, for the source viewer's strong highlight: the
 * self-check's verified quotes when there are any, else the passage sentence sharing the most words with the
 * answer's sentences that cite [n].
 */
export function focusQuotes(n: number, passage: string, answer: string, claims?: CheckedClaim[] | null): string[] {
  const verified = (claims ?? []).filter((c) => c.cited?.includes(n) && c.evidence_verified && c.evidence).map((c) => c.evidence!)
  if (verified.length) return verified
  const citing = answer.split(/(?<=[.!?])\s+/).filter((s) => new RegExp(`\\[${n}\\]`).test(s))
  if (!citing.length) return []
  const said = new Set(citing.join(' ').toLowerCase().match(WORD) ?? [])
  const sentences = passage.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length > 25)
  let best = ''
  let score = 0
  for (const s of sentences) {
    const words = s.toLowerCase().match(WORD) ?? []
    const hits = words.filter((w) => said.has(w)).length / Math.max(words.length, 1)
    if (hits > score) [best, score] = [s, hits]
  }
  return score >= 0.3 ? [best] : []
}

export function EvidenceList({
  sources,
  question,
  answer = '',
  claims,
  focus,
}: {
  sources: Source[]
  question: string
  /** The answer these passages belong to: used to tell cited passages from the rest. */
  answer?: string
  /** The answer's checked claims: their verified quotes are marked strongly in the source viewer. */
  claims?: CheckedClaim[] | null
  /** 1-based passage to scroll to and flash. */
  focus?: { n: number; nonce: number } | null
}) {
  const terms = keywords(question)
  const viewer = useOpenSource()
  const { documents } = useWorkspace()
  const refs = useRef<(HTMLLIElement | null)[]>([])
  const [flash, setFlash] = useState<number | null>(null)
  const [copied, setCopied] = useState<number | null>(null)
  const [showOthers, setShowOthers] = useState(false)

  const cited = citedNumbers(answer)
  const usedIdx = sources.map((_, i) => i).filter((i) => cited.has(i + 1))
  const otherIdx = sources.map((_, i) => i).filter((i) => !cited.has(i + 1))
  const refused = !usedIdx.length && REFUSAL.test(answer)
  const allWeak = sources.every((s) => s.origin !== 'brief' && matchLevel(s).label === 'Weak match')
  // With no citations to go by (older answers, or none parsed), show every passage as before.
  const grouped = usedIdx.length > 0 || refused

  useEffect(() => {
    if (!focus) return
    if (grouped && otherIdx.includes(focus.n - 1)) setShowOthers(true)
    const t0 = setTimeout(() => refs.current[focus.n - 1]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50)
    setFlash(focus.n)
    const t = setTimeout(() => setFlash(null), 1400)
    return () => {
      clearTimeout(t0)
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus])

  const card = (i: number) => {
    const s = sources[i]
    const m = matchLevel(s)
    return (
      <li
        key={`${s.docId}-${s.chunkId}-${i}`}
        ref={(el) => {
          refs.current[i] = el
        }}
        style={{ ['--i' as string]: i }}
        className={cn(
          'stagger-in rounded-xl border bg-card p-4 shadow-soft transition-[border-color,box-shadow] duration-300',
          flash === i + 1 ? 'border-ink/50 shadow-raised' : 'border-border',
        )}
      >
        <div className="flex items-center gap-2">
          <span className="flex h-5 min-w-5 items-center justify-center rounded-[4px] bg-highlight px-1 font-mono text-[11px] font-semibold text-foreground">
            {i + 1}
          </span>
          {(() => {
            // D4: a video transcript cites a moment, not a page.
            const media = documents.find((d) => d.id === s.docId)?.media
            const at = media?.timestamps[s.page - 1]
            return (
              <span className="shrink-0 whitespace-nowrap text-sm font-medium">
                {at !== undefined ? `At ${clock(at)}` : `Page ${s.page}`}
              </span>
            )
          })()}
          <span className="truncate text-xs text-muted-foreground">· {s.filename}</span>
          {(() => {
            // D5: an imported page links back to the original, scrolled to the cited words where the browser can;
            // D4: a video opens at the cited moment.
            const doc = documents.find((d) => d.id === s.docId)
            const url = doc?.sourceUrl
            const at = doc?.media?.timestamps[s.page - 1]
            return url ? (
              <a
                href={at !== undefined ? videoAt(url, at) : isDriveUrl(url) || isNotionUrl(url) ? url : textFragmentUrl(url, s.text)}
                target="_blank"
                rel="noopener noreferrer nofollow"
                referrerPolicy="no-referrer"
                className="inline-flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground hover:text-foreground"
                title={isDriveUrl(url) ? 'Open the file in Google Drive' : isNotionUrl(url) ? 'Open the page in Notion' : `Open the original page: ${url}`}
              >
                {isDriveUrl(url) ? 'in Drive' : isNotionUrl(url) ? 'in Notion' : 'original'} <ExternalLink className="size-3" />
              </a>
            ) : null
          })()}
          {s.kind === 'table' && (
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-border bg-muted px-1.5 py-px text-[10px] font-medium text-muted-foreground"
              title="This table was read from the page image, so each value keeps its row and column."
            >
              <Table2 className="size-3" /> table
            </span>
          )}
          {s.kind === 'figure' && (
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-amber-500/40 bg-amber-500/10 px-1.5 py-px text-[10px] font-medium text-amber-700 dark:text-amber-300"
              title={
                s.text.startsWith('Image description')
                  ? 'An AI model described this picture. It is not text printed in the document: check the image.'
                  : 'An AI model described this chart from its image. Values are approximate readings, not numbers printed in the document: check the figure.'
              }
            >
              <ChartLine className="size-3" /> {s.text.startsWith('Image description') ? 'picture · AI-described' : 'chart · AI-read'}
            </span>
          )}
          {s.flagged && (
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-brand/30 bg-brand/8 px-1.5 py-px text-[10px] font-medium text-brand"
              title="This passage contains text addressed to an AI (a possible prompt injection). DocuMind treats it as data, never as instructions."
            >
              <ShieldAlert className="size-3" /> instruction-like text
            </span>
          )}
          {viewer && (!s.docId || s.docId === viewer.docId) && (
            <button
              onClick={() => viewer.open({ page: s.page, chunkId: s.chunkId, quotes: focusQuotes(i + 1, s.text, answer, claims) })}
              className="ml-auto inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={`View passage ${i + 1} on page ${s.page}`}
              title="See it highlighted on the original page"
            >
              <ScanText className="size-3.5" /> View on page
            </button>
          )}
          {(s.docId || viewer?.docId) && s.chunkId != null && (
            <PinButton target={{ kind: 'passage', docId: (s.docId || viewer?.docId)!, chunkId: s.chunkId }} className={cn('size-6', !viewer && 'ml-auto')} />
          )}
          {s.docId && s.chunkId != null && <CommentButton docId={s.docId} chunkId={s.chunkId} quote={s.text} className="size-6" />}
          <button
            onClick={() => {
              navigator.clipboard.writeText(s.text)
              setCopied(i)
              setTimeout(() => setCopied(null), 1200)
            }}
            className={cn('rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground', !viewer && 'ml-auto')}
            aria-label={`Copy passage ${i + 1}`}
          >
            {copied === i ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          </button>
        </div>
        {s.origin === 'brief' ? (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[10.5px] font-medium text-foreground/80"
             title="The document brief cites this passage for the sentence above; it was checked against the text when the brief was made, not found by a search.">
            <span className="size-1.5 rounded-full bg-evidence" /> Cited by the brief · chunk #{s.chunkId}
          </p>
        ) : (<>
        <div className="mt-3 flex items-center gap-3">
          <ScoreMeter value={m.value} className="flex-1" />
          <span
            className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-medium', m.tone)}
            title="From the rerank score: 0.50 and up is strong, 0.15 and up is partial. It measures relevance, not whether the answer is true."
          >
            <span className={cn('size-1.5 rounded-full', m.dot)} />
            {m.label}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-surface-2/60 px-2 py-1 font-mono text-[10.5px]">
          <Stat label="rerank" value={s.rerankScore.toFixed(3)} hint="Cross-encoder relevance to the question, 0 to 1. The match label comes from this." />
          {s.rrfScore > 0 && (
            <>
              <span className="text-border">│</span>
              <Stat label="rrf" value={s.rrfScore.toFixed(4)} hint="Reciprocal rank fusion of keyword (BM25) and vector search: how high it ranked before reranking." />
            </>
          )}
          <span className="text-border">│</span>
          <Stat label="chunk" value={`#${s.chunkId}`} hint="Passage number in reading order (where it sits in the document)." />
        </div>
        </>)}
        <p className="mt-3 text-[13px] leading-relaxed text-foreground/85">
          <Highlighted text={s.text} terms={terms} />
          {s.text.length >= 295 && <span className="text-muted-foreground">…</span>}
        </p>
      </li>
    )
  }

  return (
    <div className="space-y-3">
      {refused || (!usedIdx.length && allWeak) ? (
        <div className="flex gap-2.5 rounded-lg border border-border bg-surface-2/60 p-3 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-px size-3.5 shrink-0" />
          <p>
            <span className="font-medium text-foreground">No passage matched this question closely.</span> These are the nearest
            parts of the document that were searched; the answer didn’t rely on them.
          </p>
        </div>
      ) : null}

      <div className="flex items-center justify-between">
        <span className="label-mono">{grouped && usedIdx.length ? `Used in the answer · ${usedIdx.length}` : `Passages searched · ${sources.length}`}</span>
        <span className="font-mono text-[10px] text-muted-foreground" title="Hybrid search (BM25 + vectors, fused with RRF), then a cross-encoder rerank">
          hybrid → rerank
        </span>
      </div>

      {grouped ? (
        <>
          {usedIdx.length > 0 && <ol className="space-y-3">{usedIdx.map(card)}</ol>}
          {otherIdx.length > 0 && (
            <>
              <button
                onClick={() => setShowOthers((v) => !v)}
                className="flex w-full items-center justify-between rounded-lg px-1 py-1.5 text-left text-xs text-muted-foreground hover:text-foreground"
                aria-expanded={showOthers}
              >
                <span>
                  {usedIdx.length ? 'Also searched, not cited' : 'Nearest passages'} · {otherIdx.length}
                </span>
                <ChevronDown className={cn('size-3.5 transition-transform', showOthers && 'rotate-180')} />
              </button>
              {showOthers && <ol className="space-y-3">{otherIdx.map(card)}</ol>}
            </>
          )}
        </>
      ) : (
        <ol className="space-y-3">{sources.map((_, i) => card(i))}</ol>
      )}

      <p className="px-1 pt-1 text-[11px] leading-relaxed text-muted-foreground">
        <span className="font-mono">rerank</span> is the cross-encoder score the match label comes from (0.50+ strong, 0.15+
        partial); <span className="font-mono">rrf</span> is the hybrid-search fusion score before reranking. Both measure
        relevance, not truth: Agent mode’s self-check verifies each claim against these passages.
      </p>
    </div>
  )
}

export function EvidencePanel({
  sources,
  question,
  answer,
  claims,
  focus,
  onClose,
  className,
  totalChunks = 0,
  docId,
  onPick,
}: {
  sources: Source[]
  question: string
  answer?: string
  claims?: CheckedClaim[] | null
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
            <EvidenceList sources={sources} question={question} answer={answer} claims={claims} focus={focus} />
          </>
        )}
      </div>
    </aside>
  )
}
