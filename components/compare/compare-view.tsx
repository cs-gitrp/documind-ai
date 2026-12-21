'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeftRight, ChevronDown, ChevronLeft, Columns2, RotateCcw, ScanSearch, Search, X } from 'lucide-react'
import { useArtifact } from '@/lib/use-artifact'
import { plural, stripExt } from '@/lib/format'
import { useWorkspace } from '@/lib/workspace'
import { cn } from '@/lib/utils'
import '@/components/collections/folder.css'
import { FileBadge, Panel, btn } from '@/components/shared/brand'
import { Leafing } from '@/components/shared/leafing'
import { Page, PageTitle } from '@/components/shared/page'
import { Cover, titleOf } from '@/components/documents/cover'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { PassageSheet } from './passage-sheet'
import type { CompareCite, CompareData, CompareRow, CompareSide, DocumentItem } from '@/lib/types'

import { UnreadNote } from '@/components/shared/unread-note'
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
  const topicInput = useRef<HTMLInputElement>(null)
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
    <Page>
      <Link href="/documents" className="-ml-1 inline-flex items-center gap-1 rounded-md px-1 py-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground">
        <ChevronLeft className="size-3.5" /> Library
      </Link>
      <PageTitle title="Side by *side*" className="mt-3">
        Two policies, two contracts, two drafts: where they differ, each side cited in its own pages.
      </PageTitle>

      {/* ── The two documents ── */}
      <div className="mt-12 grid items-stretch gap-4 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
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
        className="big-search flex mt-8 items-center gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          go({ topic: draft })
        }}
      >
        <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          ref={topicInput}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={200}
          placeholder="Everything that differs, or one topic: termination, pricing, data retention…"
          aria-label="Compare on one topic"
          className="h-14 min-w-0 flex-1 text-[clamp(1.05rem,0.95rem+0.6vw,1.4rem)] tracking-[-0.015em] placeholder:text-muted-foreground/60"
        />
        {topic && (
          <button type="button" onClick={() => go({ topic: '' })} className={btn.iconSm} aria-label="Compare everything">
            <X />
          </button>
        )}
        {draft.trim() !== topic && (
          <button type="submit" className={btn.accent}>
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
          <p className="pulse-text mb-6 flex items-center gap-5 text-[16px] text-muted-foreground">
            <span><Leafing /></span>
            {(state.status === 'working' && state.artifact.progress?.message) || 'Reading both documents'}
          </p>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border-[1.5px] border-dashed border-border" style={{ animationDelay: `${i * 120}ms` }} />
          ))}
        </div>
      ) : (
        <>
          {!!data.stats.batches_failed && host && (
            <UnreadNote docId={host.id} kind="compare" params={artifactParams} what="comparison" missed={data.stats.batches_failed} of={data.stats.batches ?? data.stats.batches_failed} onStarted={retry} className="mt-6" />
          )}
          <PartlyReadNote stats={data.stats} topic={topic} onTopic={() => topicInput.current?.focus()} />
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
                  <p className="font-display text-xl">{data.stats.batches_failed ? 'No differences in the parts that could be read' : topic ? `No differences on “${topic}”` : 'No differences found'}</p>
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
    </Page>
  )
}

function Slot({ label, doc, docs, exclude, onPick }: { label: string; doc?: DocumentItem; docs: DocumentItem[]; exclude: string; onPick: (id: string) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          'group flex min-h-40 min-w-0 items-center gap-6 rounded-[24px] border px-6 py-5 text-left transition-colors',
          doc ? 'desk-mat hover:border-foreground/25' : 'border-[1.5px] border-dashed border-foreground/20 hover:border-brand',
        )}
        aria-label={`Document ${label}`}
      >
        {doc ? (
          <>
            <Cover doc={doc} className={cn('sheet-lift w-24 shrink-0 sm:w-28', label === 'A' ? '-rotate-2' : 'rotate-2')} />
            <span className="min-w-0 flex-1">
              <span className="line-clamp-3 font-display text-[clamp(1.2rem,1rem+0.9vw,1.7rem)]">{titleOf(doc.filename)}</span>
              <span className="mt-1.5 block text-[14px] text-muted-foreground">{plural(doc.pages, 'page')}</span>
            </span>
          </>
        ) : (
          <span className="flex-1 font-display text-[1.5rem] text-muted-foreground group-hover:text-foreground">Choose a document</span>
        )}
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 w-[min(22rem,calc(100vw-2rem))]">
        {docs.length === 0 && <p className="px-2 py-3 text-sm text-muted-foreground">No finished documents yet.</p>}
        {docs.map((d) => (
          <DropdownMenuItem key={d.id} current={d.id === doc?.id} disabled={d.id === exclude} onClick={() => onPick(d.id)}>
            <FileBadge filename={d.filename} type={d.fileType} size="sm" />
            <span className="min-w-0 flex-1 truncate"><span className="menu-mark">{d.filename}</span></span>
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
          {side.quoted === false ? (
            <p className="text-[13.5px] leading-relaxed text-foreground/90">
              {side.text}
              <span className="ml-1.5 whitespace-nowrap text-[11px] text-muted-foreground">described, not quoted</span>
            </p>
          ) : (
            <p className="text-[13.5px] leading-relaxed text-foreground/90">{side.quoted ? <>&ldquo;{side.text}&rdquo;</> : side.text}</p>
          )}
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

/** Long documents are compared within the free models' budget: say what wasn't read, and how to check a subject fully. */
function PartlyReadNote({ stats, topic, onTopic }: { stats: CompareData['stats']; topic: string; onTopic: () => void }) {
  const pairs = Number(stats.pairs_left_out ?? 0)
  const passages = Number(stats.passages_left_out ?? 0)
  const unchecked = Number(stats.rows_unchecked ?? 0)
  if (!pairs && !passages && !unchecked) return null
  const checked = unchecked
    ? ` ${plural(unchecked, 'difference')} couldn’t be double-checked against both documents while the AI models were busy.`
    : ''
  if (!pairs && !passages) {
    return (
      <div role="note" className="mt-6 flex items-center gap-3 rounded-2xl border border-border bg-surface/60 px-3 py-2.5 text-[13px] leading-relaxed text-muted-foreground">
        <ScanSearch className="size-4 shrink-0" aria-hidden="true" />
        <span>{checked.trim()} Compare again later for a full check.</span>
      </div>
    )
  }
  const text = pairs && !topic
    ? `These are long documents, so the ${Number(stats.pairs ?? 0)} closest-matching pairs of passages were compared and ${pairs} more ${pairs === 1 ? 'wasn’t' : 'weren’t'}. Differences elsewhere may be missing.`
    : `These documents are very long, so ${plural(passages, 'passage')} between the ones read weren’t looked at. Differences there may be missing.`
  return (
    <div role="note" className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-border bg-surface/60 px-3 py-2.5 text-[13px] leading-relaxed text-muted-foreground">
      <ScanSearch className="size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 basis-52">{text}{checked} To check one subject fully, compare on that topic.</span>
      {!topic && (
        <button onClick={onTopic} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted">
          <Search className="size-3.5" aria-hidden="true" /> Pick a topic
        </button>
      )}
    </div>
  )
}
