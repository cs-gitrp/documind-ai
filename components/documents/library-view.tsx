'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowUpDown, CornerDownLeft, FolderPlus, Loader2, MessagesSquare, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { addToCollection, deleteDocument, listCollections, searchPassages } from '@/lib/api'
import { useFeature, useFeatures } from '@/lib/features'
import { formatBytes, plural } from '@/lib/format'
import { useWorkspace } from '@/lib/workspace'
import type { CollectionItem, DocumentItem, PassageHit } from '@/lib/types'
import { FileBadge, btn } from '@/components/shared/brand'
import { useConfirm } from '@/components/shared/confirm'
import { MarkerRow } from '@/components/shared/marker'
import { Rise } from '@/components/shared/rise'
import { DocumentViewerSheet, type SourceTarget } from '@/components/chat/source-viewer'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { CoverCard, DocumentRow } from './document-card'
import { DocumentSheet } from './document-sheet'
import { RenameDialog, useDeleteDocument } from './document-actions'
import { Shelves } from './shelf'
import { UploadDropzone } from './upload-dropzone'

type View = 'shelf' | 'covers' | 'list'
type Filter = 'all' | 'indexed' | 'processing' | 'failed'
type Sort = 'recent' | 'name' | 'size'

const VIEWS: { id: View; label: string }[] = [
  { id: 'shelf', label: 'Shelf' },
  { id: 'covers', label: 'Covers' },
  { id: 'list', label: 'List' },
]
const SORTS: Record<Sort, string> = { recent: 'Newest first', name: 'By name', size: 'Largest first' }

const isFailed = (d: DocumentItem) => d.status === 'failed' || d.status === 'error'

/** The library: search it like a sentence, see it as a shelf, covers or a list, and put things in from anywhere. */
export function LibraryView({ documents, loading, autoUpload = false, openTray = false, onOpened }: { documents: DocumentItem[]; loading: boolean; autoUpload?: boolean; openTray?: boolean; onOpened?: () => void }) {
  const keptDays = useFeatures()?.retention_days
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('recent')
  const [view, setViewState] = useState<View>('covers')
  const [tray, setTray] = useState(autoUpload || openTray)
  // asked for from another page, or again from Ctrl K while already here
  useEffect(() => {
    if (!autoUpload && !openTray) return
    setTray(true)
    onOpened?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoUpload, openTray])
  const [picked, setPicked] = useState<string[]>([])
  /** documents with a passage that matches the search */
  const [found, setFound] = useState<{ q: string; ids: string[] }>({ q: '', ids: [] })
  const [detailId, setDetailId] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<DocumentItem | null>(null)
  const [collections, setCollections] = useState<CollectionItem[]>([])
  const collectionsOn = useFeature('collections')
  const deleteDoc = useDeleteDocument()
  const search = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const saved = localStorage.getItem('documind_library_view') as View | null
    setViewState(saved && VIEWS.some((v) => v.id === saved) ? saved : window.innerWidth >= 900 ? 'shelf' : 'covers')
  }, [])
  const setView = (v: View) => {
    localStorage.setItem('documind_library_view', v)
    setViewState(v)
  }
  const loadCollections = () => listCollections().then(setCollections).catch(() => {})
  useEffect(() => {
    if (collectionsOn) loadCollections()
  }, [collectionsOn])

  // "/" goes to the search, as it does in a book's index
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || /input|textarea|select/i.test((e.target as HTMLElement).tagName)) return
      e.preventDefault()
      search.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const counts = useMemo(
    () => ({
      all: documents.length,
      indexed: documents.filter((d) => d.status === 'indexed').length,
      processing: documents.filter((d) => d.status === 'processing').length,
      failed: documents.filter(isFailed).length,
    }),
    [documents],
  )
  const shownFilter = filter !== 'all' && counts[filter] === 0 ? 'all' : filter
  const term = q.trim().toLowerCase()
  const matches = (d: DocumentItem) => d.filename.toLowerCase().includes(term) || d.summary.toLowerCase().includes(term) || (term.length > 2 && found.q === q.trim() && found.ids.includes(d.id))

  // Your own documents always come before the shared samples; the chosen sort applies within each group.
  const sorted = useMemo(
    () =>
      documents
        .filter((d) => shownFilter === 'all' || (shownFilter === 'failed' ? isFailed(d) : d.status === shownFilter))
        .sort(
          (a, b) =>
            Number(a.demo) - Number(b.demo) ||
            (sort === 'name' ? a.filename.localeCompare(b.filename) : sort === 'size' ? b.sizeBytes - a.sizeBytes : b.uploadedAt.getTime() - a.uploadedAt.getTime()),
        ),
    [documents, shownFilter, sort],
  )
  const shown = term ? sorted.filter(matches) : sorted
  const detail = documents.find((d) => d.id === detailId) || null
  const pages = documents.reduce((s, d) => s + d.pages, 0)
  const bytes = documents.reduce((s, d) => s + d.sizeBytes, 0)
  const empty = !loading && documents.length === 0

  const handlers = {
    onOpenDetails: (d: DocumentItem) => setDetailId(d.id),
    onRename: (d: DocumentItem) => setRenaming(d),
    onDelete: async (d: DocumentItem) => {
      if (await deleteDoc(d)) setDetailId(null)
    },
  }
  const toggle = (d: DocumentItem) => setPicked((p) => (p.includes(d.id) ? p.filter((x) => x !== d.id) : [...p, d.id]))

  return (
    <div className="relative min-h-full">
      <div className="hero-rules pointer-events-none absolute inset-x-0 top-0 h-[26rem]" aria-hidden="true" />
      <div className="relative mx-auto w-full max-w-[92rem] px-5 pb-28 pt-[clamp(2rem,6vh,4.5rem)] sm:px-10">
        <header>
          <h1 className="sr-only">Library</h1>
          <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
            <label className="big-search min-w-0 flex-1 basis-[20rem]">
              <span className="sr-only">Search your library</span>
              <input
                ref={search}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && (q ? setQ('') : e.currentTarget.blur())}
                placeholder=" "
                spellCheck={false}
                className="font-display h-[1.5em] text-[clamp(2.1rem,1rem+3.9vw,4.4rem)]"
              />
              <span className="ghost font-display text-[clamp(2.1rem,1rem+3.9vw,4.4rem)]" aria-hidden="true">
                <Rise text="Search your *library*" />
              </span>
              {q && (
                <button
                  onClick={() => {
                    setQ('')
                    search.current?.focus()
                  }}
                  className={cn(btn.icon, 'absolute right-0 top-1/2 -translate-y-1/2')}
                  aria-label="Clear the search"
                >
                  <X />
                </button>
              )}
            </label>
            <button onClick={() => setTray((t) => !t)} aria-expanded={tray || empty} className={cn(btn.accent, '!h-12 rounded-full !px-6 text-[15px]')}>
              <Plus className={cn('transition-transform duration-500 ease-[var(--ease-out-expo)]', tray && 'rotate-[135deg]')} /> {tray ? 'Close' : 'Add documents'}
            </button>
          </div>
          <p className="mt-4 text-[14px] text-muted-foreground">
            {loading ? (
              'Fetching your documents…'
            ) : empty ? (
              'Nothing here yet. Add a paper, a contract, a manual or your notes.'
            ) : (
              <>
                {plural(documents.length, 'document')}, {plural(pages, 'page')}, {formatBytes(bytes)}. Search names, or the words inside.
                {keptDays ? <span className="block">Documents are kept for {keptDays} days, then deleted. Keep your own copies.</span> : null}
              </>
            )}
          </p>
        </header>

        <div className="tray mt-2" data-open={tray || empty} inert={!(tray || empty)}>
          <div>
            <UploadDropzone autoOpen={autoUpload} wholePage onActivity={() => setTray(true)} className="pb-2 pt-6" />
          </div>
        </div>

        {!empty && (
          <div className="mb-8 mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-border pb-3">
            <MarkerRow role="tablist" aria-label="View" className="flex items-center">
              {VIEWS.map((v) => (
                <button
                  key={v.id}
                  role="tab"
                  aria-selected={view === v.id}
                  onClick={() => setView(v.id)}
                  className={cn('rounded-md px-3 py-1 text-[15px] transition-colors first:pl-1', view === v.id ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground')}
                >
                  {v.label}
                </button>
              ))}
            </MarkerRow>
            {(counts.processing > 0 || counts.failed > 0) && (
              <div className="flex items-center gap-1 text-[13px]" role="group" aria-label="Status">
                {(['all', 'indexed', 'processing', 'failed'] as const)
                  .filter((f) => f === 'all' || counts[f])
                  .map((f) => (
                    <button
                      key={f}
                      aria-pressed={shownFilter === f}
                      onClick={() => setFilter(f)}
                      className={cn('rounded-full px-2.5 py-1 tabular-nums transition-colors', shownFilter === f ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground')}
                    >
                      {{ all: 'All', indexed: 'Ready', processing: 'Being read', failed: 'Failed' }[f]} {counts[f]}
                    </button>
                  ))}
              </div>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger className="ml-auto inline-flex items-center gap-2 rounded-md px-2 py-1 text-[13px] text-muted-foreground hover:text-foreground">
                <ArrowUpDown className="size-3.5" /> {SORTS[sort]}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                {(Object.keys(SORTS) as Sort[]).map((s) => (
                  <DropdownMenuItem key={s} current={s === sort} onClick={() => setSort(s)}>
                    <span><span className="menu-mark">{SORTS[s]}</span></span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}

        {term.length > 2 && <Inside q={q.trim()} documents={documents} onFound={setFound} />}

        {loading ? (
          <Skeleton view={view} />
        ) : empty ? null : (
          <div key={view} className="min-h-[18rem]">
            {view === 'shelf' ? (
              <Shelves documents={sorted} collections={collections} match={term ? matches : null} onOpen={handlers.onOpenDetails} />
            ) : view === 'covers' ? (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(40vw,178px),1fr))] gap-x-[clamp(1.1rem,2.4vw,2.6rem)] gap-y-11">
                {shown.map((d, i) => (
                  <li key={d.id} className="drop-in" style={{ ['--i' as string]: i }}>
                    <CoverCard doc={d} {...handlers} picked={picked.includes(d.id)} picking={picked.length > 0} onPick={() => toggle(d)} />
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="divide-y divide-border">
                {shown.map((d, i) => (
                  <li key={d.id} className="stagger-in" style={{ ['--i' as string]: i }}>
                    <DocumentRow doc={d} {...handlers} picked={picked.includes(d.id)} onPick={() => toggle(d)} />
                  </li>
                ))}
              </ul>
            )}
            {term && shown.length === 0 && view !== 'shelf' && <p className="py-6 text-[15px] text-muted-foreground">No document is called that.</p>}
          </div>
        )}

      </div>

      <PickBar picked={picked} documents={documents} collections={collections} onClear={() => setPicked([])} onChanged={loadCollections} />
      <DocumentSheet
        doc={detail}
        open={!!detail}
        collections={collections}
        onOpenChange={(o) => !o && setDetailId(null)}
        onOpenDetails={handlers.onOpenDetails}
        onRename={handlers.onRename}
        onDelete={handlers.onDelete}
      />
      <RenameDialog doc={renaming} open={!!renaming} onOpenChange={(o) => !o && setRenaming(null)} />
    </div>
  )
}

function Skeleton({ view }: { view: View }) {
  return view === 'shelf' ? (
    <div aria-busy="true" aria-label="Loading your library">
      <div className="shelf">
        {[52, 70, 44, 88, 60, 48, 66, 56].map((w, i) => (
          <span
            key={i}
            className="animate-pulse rounded-sm border-[1.5px] border-dashed border-border"
            style={{ width: w, height: 214 + (i % 4) * 14, animationDelay: `${i * 90}ms` }}
          />
        ))}
      </div>
      <div className="plank" />
    </div>
  ) : (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(40vw,178px),1fr))] gap-x-9 gap-y-11" aria-busy="true" aria-label="Loading your library">
      {Array.from({ length: 6 }, (_, i) => (
        <span key={i} className="aspect-[1/1.32] animate-pulse rounded-md border-[1.5px] border-dashed border-border" style={{ animationDelay: `${i * 90}ms` }} />
      ))}
    </div>
  )
}

/** A snippet with the searched words marked. */
export function Marked({ text, q }: { text: string; q: string }) {
  const words = [...new Set(q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2))]
  if (!words.length) return <>{text}</>
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'giu')
  return (
    <>
      {text.split(re).map((t, i) =>
        i % 2 ? (
          <mark key={i} className="rounded-[2px] bg-highlight text-foreground">
            {t}
          </mark>
        ) : (
          t
        ),
      )}
    </>
  )
}

/** The passages inside the documents that match, a moment after you stop typing. */
function Inside({ q, documents, onFound }: { q: string; documents: DocumentItem[]; onFound: (found: { q: string; ids: string[] }) => void }) {
  const [hits, setHits] = useState<PassageHit[] | null>(null)
  const [busy, setBusy] = useState(true)
  const [failed, setFailed] = useState(false)
  const [again, setAgain] = useState(0)
  const [open, setOpen] = useState<{ doc: DocumentItem; target: SourceTarget } | null>(null)

  useEffect(() => {
    let live = true
    setBusy(true)
    const t = setTimeout(() => {
      searchPassages(q, undefined, 5)
        .then((r) => {
          if (!live) return
          setHits(r.results)
          setFailed(false)
          onFound({ q, ids: r.results.slice(0, 5).map((h) => h.docId) })
        })
        .catch(() => {
          if (!live) return
          setHits(null)
          setFailed(true)
        })
        .finally(() => live && setBusy(false))
    }, 450)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [q, onFound, again])

  return (
    <section className="mb-14" aria-live="polite" aria-label="Inside your documents">
      <h2 className="flex items-center gap-3 font-display text-[clamp(1.5rem,1.1rem+1.2vw,2.1rem)]">
        Inside your documents {busy && <Loader2 className="size-5 animate-spin text-muted-foreground" />}
      </h2>
      {hits && hits.length === 0 && !busy && <p className="mt-3 text-[15px] text-muted-foreground">No page says that.</p>}
      {failed && !busy && (
        <p className="mt-3 text-[15px] text-muted-foreground">
          The search didn’t get through.{' '}
          <button onClick={() => setAgain((n) => n + 1)} className="text-foreground underline underline-offset-4">
            Try again
          </button>
        </p>
      )}
      <ol className={cn('mt-4 transition-opacity', busy && 'opacity-50')}>
        {hits?.map((h, i) => {
          const doc = documents.find((d) => d.id === h.docId)
          return (
            <li key={`${h.docId}-${h.chunkId}`} className="stagger-in border-t border-border first:border-t-0" style={{ ['--i' as string]: i }}>
              <button
                disabled={!doc}
                onClick={() => doc && setOpen({ doc, target: { page: h.page ?? 1, chunkId: h.chunkId, docId: doc.id } })}
                className="group grid w-full cursor-pointer gap-x-8 gap-y-2 py-5 text-left md:grid-cols-[15rem_minmax(0,1fr)_auto]"
              >
                <span className="flex items-start gap-3">
                  <FileBadge filename={h.docName} type={doc?.fileType} size="sm" />
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-[14px] font-medium leading-snug group-hover:text-brand">{h.docName}</span>
                    {h.page && <span className="text-xs text-muted-foreground">Page {h.page}</span>}
                  </span>
                </span>
                <span className="line-clamp-3 max-w-[46rem] text-[15px] leading-relaxed text-muted-foreground group-hover:text-foreground">
                  <Marked text={h.snippet} q={q} />
                </span>
                <span className="hidden items-center gap-1.5 self-center text-xs text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 md:flex">
                  See the page <CornerDownLeft className="size-3.5" />
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      <DocumentViewerSheet doc={open?.doc ?? null} target={open?.target ?? { page: 1 }} onClose={() => setOpen(null)} />
    </section>
  )
}

/** What you can do with several documents at once. */
function PickBar({
  picked,
  documents,
  collections,
  onClear,
  onChanged,
}: {
  picked: string[]
  documents: DocumentItem[]
  collections: CollectionItem[]
  onClear: () => void
  onChanged: () => void
}) {
  const router = useRouter()
  const confirm = useConfirm()
  const { refresh } = useWorkspace()
  const docs = documents.filter((d) => picked.includes(d.id))
  if (!docs.length) return null
  const ready = docs.filter((d) => d.status === 'indexed')
  const mine = docs.filter((d) => !d.demo)
  const own = collections.filter((c) => c.role === 'owner')

  const ask = () => {
    sessionStorage.removeItem('documind_session_id')
    router.push(ready.length === 1 ? `/chat?docId=${ready[0].id}` : `/chat?docs=${ready.map((d) => d.id).join(',')}&new=${Date.now()}`)
  }
  const add = async (c: CollectionItem) => {
    try {
      await addToCollection(c.id, docs.map((d) => d.id))
      toast.success(`Added to “${c.name}”`)
      onClear()
      onChanged()
    } catch (e) {
      toast.error('Could not add them', { description: e instanceof Error ? e.message : undefined })
    }
  }
  const remove = async () => {
    const ok = await confirm({
      title: `Delete ${plural(mine.length, 'document')}?`,
      description: `${mine.length < docs.length ? 'The samples you picked stay. ' : ''}The files, their search index and their conversations will be removed. This cannot be undone.`,
      confirmLabel: `Delete ${mine.length}`,
      destructive: true,
    })
    if (!ok) return
    const results = await Promise.allSettled(mine.map((d) => deleteDocument(d.id)))
    const lost = results.filter((r) => r.status === 'rejected').length
    if (lost) toast.error(`${plural(lost, 'document')} could not be deleted`)
    else toast.success(`Deleted ${plural(mine.length, 'document')}`)
    onClear()
    refresh()
  }

  const item = 'inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-sm hover:bg-ink-foreground/15 disabled:opacity-40'
  return (
    <div className="pointer-events-none sticky bottom-6 z-20 flex justify-center px-4">
      <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-3xl bg-ink p-1.5 pl-5 text-ink-foreground shadow-float animate-in fade-in-0 slide-in-from-bottom-4">
        <span className="pr-3 text-sm tabular-nums">{docs.length} picked</span>
        <button onClick={ask} disabled={!ready.length} className={item}>
          <MessagesSquare className="size-4" /> Ask {docs.length > 1 ? 'these' : 'this'}
        </button>
        {own.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger className={item}>
              <FolderPlus className="size-4" /> Add to a collection
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" className="max-h-72 w-56">
              {own.map((c) => (
                <DropdownMenuItem key={c.id} className="cursor-pointer" onClick={() => add(c)}>
                  <span className="truncate">{c.name}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {mine.length > 0 && (
          <button onClick={remove} className={cn(item, 'hover:bg-destructive hover:text-white')}>
            <Trash2 className="size-4" /> Delete
          </button>
        )}
        <button onClick={onClear} className={cn(item, 'w-9 justify-center px-0')} aria-label="Clear the selection">
          <X className="size-4" />
        </button>
      </div>
    </div>
  )
}
