'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeftRight, Check, ChevronDown, ChevronLeft, Columns2, Loader2, RotateCcw, Search, X } from 'lucide-react'
import { getChunk } from '@/lib/api'
import { useArtifact } from '@/lib/use-artifact'
import { plural, stripExt } from '@/lib/format'
import { useWorkspace } from '@/lib/workspace'
import { cn } from '@/lib/utils'
import { FileBadge, Panel, btn } from '@/components/shared/brand'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { PinButton } from '@/components/notebook/pin-button'
import type { CompareCite, CompareData, CompareRow, CompareSide, DocumentItem } from '@/lib/types'

export { compareHref } from './href'

type Kind = CompareRow['kind']
interface ViewRow {
  topic: string
  kind: Kind
  difference: string
  left: CompareSide | null
  right: CompareSide | null
  closest?: CompareRow['closest']
  unreviewed?: boolean
}
type Open = { doc: DocumentItem | { id: string; filename: string }; cite: CompareCite; quote?: string } | null

/** 2.1 cross-document compare (PLAN-2.1 B2): two documents side by side, each claim cited in its own document. */
export function CompareView() {
  const params = useSearchParams()
  const router = useRouter()
  const { documents } = useWorkspace()
  const ready = useMemo(() => documents.filter((d) => d.status === 'indexed'), [documents])
  const aId = params.get('a') || ''
  const bId = params.get('b') || ''
  const topic = params.get('topic') || ''
  const a = ready.find((d) => d.id === aId)
  const b = ready.find((d) => d.id === bId)
  const [draft, setDraft] = useState(topic)
  const [only, setOnly] = useState<Kind | null>(null)
  const [open, setOpen] = useState<Open>(null)
  useEffect(() => setDraft(topic), [topic])

  // The comparison is stored on an owned document: with a sample on the left, it lives on the right one.
  const flip = !!a && !!b && !!a.demo && !b.demo
  const host = flip ? b : a
  const other = flip ? a : b
  const go = (next: { a?: string; b?: string; topic?: string }) => {
    const q = new URLSearchParams()
    const na = next.a ?? aId
    const nb = next.b ?? bId
    const nt = next.topic ?? topic
    if (na) q.set('a', na)
    if (nb) q.set('b', nb)
    if (nt.trim()) q.set('topic', nt.trim())
    router.replace(`/compare?${q}`)
  }
  const artifactParams = other ? { with: other.id, ...(topic ? { topic } : {}) } : undefined
  const { state, retry } = useArtifact<CompareData>(host?.id, 'compare', !!(host && other && aId !== bId), artifactParams)
  const data = state.status === 'ready' ? state.artifact.payload : null

  const rows: ViewRow[] = useMemo(() => {
    if (!data) return []
    return data.rows.map((r) => ({
      topic: r.topic,
      difference: r.difference,
      kind: flip ? (r.kind === 'only_a' ? 'only_b' : r.kind === 'only_b' ? 'only_a' : r.kind) : r.kind,
      left: flip ? r.b : r.a,
      right: flip ? r.a : r.b,
      closest: r.closest && { ...r.closest, doc: flip ? (r.closest.doc === 'a' ? 'b' : 'a') : r.closest.doc },
      unreviewed: r.unreviewed,
    }))
  }, [data, flip])
  const counts = { differs: 0, only_a: 0, only_b: 0 } as Record<Kind, number>
  for (const r of rows) counts[r.kind]++
  const shown = only ? rows.filter((r) => r.kind === only) : rows
  const docOf = (side: 'a' | 'b') => (side === 'a' ? a : b)
  // cites in the payload name the host's sides; after a flip, 'a' cites belong to the right-hand document
  const citeDoc = (c: CompareCite) => (flip ? (c.doc === 'a' ? b : a) : docOf(c.doc))

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      <Link href="/documents" className="-ml-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground">
        <ChevronLeft className="size-3.5" /> Library
      </Link>
      <p className="label-mono mt-4">Compare</p>

      {/* ── The two documents ── */}
      <div className="mt-3 grid items-stretch gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <Slot label="A" doc={a} docs={ready} exclude={bId} onPick={(id) => go({ a: id })} />
        <button
          onClick={() => go({ a: bId, b: aId })}
          disabled={!aId || !bId}
          className={cn(btn.icon, 'mx-auto self-center rounded-full border border-border bg-card shadow-soft disabled:opacity-40')}
          aria-label="Swap the two documents"
          title="Swap"
        >
          <ArrowLeftRight className="size-4" />
        </button>
        <Slot label="B" doc={b} docs={ready} exclude={aId} onPick={(id) => go({ b: id })} />
      </div>

      {/* ── Topic ── */}
      <form
        className="mt-4 flex h-11 items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 shadow-soft transition-[border-color] focus-within:border-ink/35"
        onSubmit={(e) => {
          e.preventDefault()
          go({ topic: draft })
        }}
      >
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={200}
          placeholder="Everything that differs, or one topic: termination, pricing, data retention…"
          aria-label="Compare on one topic"
          className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
        />
        {topic && (
          <button type="button" onClick={() => go({ topic: '' })} className={btn.iconSm} aria-label="Compare everything">
            <X />
          </button>
        )}
        {draft.trim() !== topic && (
          <button type="submit" className={cn(btn.primary, 'h-7 px-2.5 text-xs')}>
            Compare
          </button>
        )}
      </form>

      {/* ── Result ── */}
      {!a || !b ? (
        <Panel className="mt-8 flex flex-col items-center px-6 py-14 text-center">
          <Columns2 className="size-5 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 font-display text-xl">Pick two documents</p>
          <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
            Two policies, two contracts, two reports: see where they differ, each side cited in its own document.
          </p>
        </Panel>
      ) : aId === bId ? (
        <Panel className="mt-8 px-6 py-10 text-center text-sm text-muted-foreground">Pick two different documents.</Panel>
      ) : state.status === 'failed' ? (
        <Panel className="mt-8 px-6 py-10 text-center">
          <p className="font-medium">Couldn’t compare these documents</p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">{state.message}</p>
          <button onClick={retry} className={cn(btn.secondary, 'mt-5')}>
            <RotateCcw className="size-4" /> Try again
          </button>
        </Panel>
      ) : !data ? (
        <div className="mt-8 space-y-3" aria-busy="true">
          <p className="flex items-center gap-2.5 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            {(state.status === 'working' && state.artifact.progress?.message) || 'Reading both documents'}
          </p>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-muted/70" style={{ animationDelay: `${i * 120}ms` }} />
          ))}
        </div>
      ) : (
        <>
          {data.stats.mode === 'near_copy' && (
            <p className="mt-6 rounded-xl border border-border bg-surface/60 px-4 py-3 text-sm text-muted-foreground">
              These read as two versions of one text ({Math.round((data.stats.shared_sentences ?? 0) * 100)}% of sentences are the same), so
              they were compared sentence by sentence. Rewording that keeps the meaning is left out.
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-2" role="toolbar" aria-label="Filter">
            {(
              [
                [null, `All ${rows.length}`],
                ['differs', `${counts.differs} differ`],
                ['only_a', `${counts.only_a} only in A`],
                ['only_b', `${counts.only_b} only in B`],
              ] as [Kind | null, string][]
            ).map(([k, label]) => (
              <button
                key={label}
                onClick={() => setOnly(k)}
                aria-pressed={only === k}
                disabled={k !== null && counts[k] === 0}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs tabular-nums transition-colors disabled:opacity-40',
                  only === k ? 'border-ink bg-ink text-ink-foreground' : 'border-border text-muted-foreground hover:bg-surface hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {rows.length === 0 ? (
            <Panel className="mt-6 px-6 py-14 text-center">
              {!topic && data.stats.mode === 'topics' && !data.stats.pairs ? (
                <>
                  <p className="font-display text-xl">Nothing to line up</p>
                  <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted-foreground">
                    These documents don’t cover the same topics, so there are no points to compare. Try a topic both might mention.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-display text-xl">{topic ? `No differences on “${topic}”` : 'No differences found'}</p>
                  <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted-foreground">
                    Every point checked says the same in both, or couldn’t be cited in both documents.
                  </p>
                </>
              )}
            </Panel>
          ) : (
            <Panel className="mt-6 overflow-hidden">
              <div className="hidden grid-cols-[minmax(0,15rem)_minmax(0,1fr)_minmax(0,1fr)] border-b border-border bg-surface/60 md:grid">
                <span className="label-mono px-5 py-2.5">Point</span>
                <HeadCell label="A" doc={a} />
                <HeadCell label="B" doc={b} />
              </div>
              <ul className="divide-y divide-border">
                {shown.map((r, i) => (
                  <li
                    key={i}
                    className="grid animate-in fade-in-0 fill-mode-both md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_minmax(0,1fr)]"
                    style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }}
                  >
                    <div className="px-4 pb-1 pt-4 sm:px-5 md:pb-4">
                      <p className="text-sm font-medium leading-snug">{r.topic}</p>
                      <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{r.difference}</p>
                      {r.unreviewed && <p className="mt-1.5 text-[11px] text-warning">Not reviewed: the model was unavailable</p>}
                    </div>
                    <SideCell label="A" side={r.left} closest={r.closest?.doc === (flip ? 'b' : 'a') ? r.closest : undefined}
                      onCite={(c, quote) => setOpen({ doc: citeDoc(c)!, cite: c, quote })} />
                    <SideCell label="B" side={r.right} closest={r.closest?.doc === (flip ? 'a' : 'b') ? r.closest : undefined}
                      onCite={(c, quote) => setOpen({ doc: citeDoc(c)!, cite: c, quote })} divided />
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <p className="mt-6 text-xs text-muted-foreground">
            Each side cites only its own document, and a point is shown only when both sides were found in the text. Open a page
            number to read the passage.
          </p>
        </>
      )}

      <PassageSheet open={open} onClose={() => setOpen(null)} />
    </div>
  )
}

function Slot({ label, doc, docs, exclude, onPick }: { label: string; doc?: DocumentItem; docs: DocumentItem[]; exclude: string; onPick: (id: string) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          'flex min-w-0 items-center gap-3 rounded-xl border bg-card px-3.5 py-3 text-left shadow-soft transition-colors hover:bg-surface',
          doc ? 'border-border' : 'border-dashed border-border',
        )}
      >
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border font-mono text-[10px] font-semibold text-muted-foreground">
          {label}
        </span>
        {doc ? (
          <>
            <FileBadge filename={doc.filename} type={doc.fileType} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium">{stripExt(doc.filename)}</span>
              <span className="block text-[11px] text-muted-foreground">{plural(doc.pages, 'page')}</span>
            </span>
          </>
        ) : (
          <span className="flex-1 text-sm text-muted-foreground">Choose a document</span>
        )}
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 w-[min(22rem,calc(100vw-2rem))] overflow-y-auto">
        {docs.length === 0 && <p className="px-2 py-3 text-sm text-muted-foreground">No finished documents yet.</p>}
        {docs.map((d) => (
          <DropdownMenuItem key={d.id} disabled={d.id === exclude} onClick={() => onPick(d.id)} className="cursor-pointer gap-2.5 py-1.5">
            <FileBadge filename={d.filename} type={d.fileType} size="sm" />
            <span className="min-w-0 flex-1 truncate">{d.filename}</span>
            {d.id === doc?.id && <Check className="size-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function HeadCell({ label, doc }: { label: string; doc?: DocumentItem }) {
  return (
    <span className="flex min-w-0 items-center gap-2 border-l border-border px-5 py-2.5">
      <span className="font-mono text-[10px] font-semibold text-muted-foreground">{label}</span>
      <span className="truncate text-xs font-medium">{doc ? stripExt(doc.filename) : ''}</span>
    </span>
  )
}

function SideCell({
  label,
  side,
  closest,
  onCite,
  divided,
}: {
  label: string
  side: CompareSide | null
  closest?: CompareRow['closest']
  onCite: (c: CompareCite, quote?: string) => void
  divided?: boolean
}) {
  return (
    <div className={cn('px-4 py-3 sm:px-5 md:py-4', 'md:border-l md:border-border', divided && 'border-t border-border/60 md:border-t-0')}>
      <span className="mb-1 block font-mono text-[10px] font-semibold text-muted-foreground md:hidden">{label}</span>
      {side ? (
        <>
          <p className="text-[13.5px] leading-relaxed text-foreground/90">{side.text}</p>
          <span className="mt-2 flex flex-wrap gap-1">
            {side.cites.map((c) => (
              <button
                key={`${c.doc}-${c.chunk_id}`}
                onClick={() => onCite(c, side.text)}
                className="rounded border border-border bg-surface px-1.5 py-px font-mono text-[10px] tabular-nums text-muted-foreground transition-colors hover:border-ink/30 hover:text-foreground"
              >
                p. {c.page}
              </button>
            ))}
          </span>
        </>
      ) : (
        <div className="rounded-lg border border-dashed border-border px-3 py-2.5">
          <p className="text-[13px] text-muted-foreground">Not covered in this document</p>
          {closest && (
            <button onClick={() => onCite(closest)} className="mt-1 text-[11px] text-muted-foreground underline decoration-border underline-offset-2 hover:text-foreground">
              Closest passage checked: p. {closest.page}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function PassageSheet({ open, onClose }: { open: Open; onClose: () => void }) {
  const [text, setText] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setText(null)
    getChunk(open.doc.id, open.cite.chunk_id)
      .then((r) => setText(r.text))
      .catch(() => setText(''))
  }, [open])
  return (
    <Sheet open={!!open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        {open && (
          <div className="flex h-full flex-col">
            <div className="border-b border-border px-5 py-4">
              <SheetTitle className="truncate pr-8 text-sm font-medium">{open.doc.filename}</SheetTitle>
              <div className="mt-1 flex items-center gap-2">
                <p className="font-mono text-[11px] text-muted-foreground">page {open.cite.page}</p>
                <PinButton target={{ kind: 'passage', docId: open.doc.id, chunkId: open.cite.chunk_id }} label className="-my-1" />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {text === null ? (
                <div className="space-y-2">
                  {[100, 94, 97, 60].map((w, i) => (
                    <div key={i} className="h-3 animate-pulse rounded bg-muted" style={{ width: `${w}%` }} />
                  ))}
                </div>
              ) : text ? (
                <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-foreground/90">
                  <Quoted text={text} quote={open.quote} />
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">This passage couldn’t be loaded.</p>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}

/** The passage with the side's sentence marked, when the side quotes it word for word (sentence-by-sentence rows). */
function Quoted({ text, quote }: { text: string; quote?: string }) {
  const words = quote?.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const m = words?.length ? new RegExp(words.join('\\s+')).exec(text) : null // the passage may wrap the sentence
  if (!m) return <>{text}</>
  return (
    <>
      {text.slice(0, m.index)}
      <mark className="mark-highlight bg-transparent text-foreground">{m[0]}</mark>
      {text.slice(m.index + m[0].length)}
    </>
  )
}
