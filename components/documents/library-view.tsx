'use client'

import { useMemo, useState } from 'react'
import { LayoutGrid, List, Search, SearchX } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSpotlightGroup } from '@/lib/motion'
import type { DocumentItem } from '@/lib/types'
import { DocumentCard, DocumentRow } from './document-card'
import { DocumentSheet } from './document-sheet'
import { RenameDialog, useDeleteDocument } from './document-actions'

type Filter = 'all' | 'indexed' | 'processing' | 'failed'
type Sort = 'recent' | 'name' | 'size'

/** Searchable, filterable document collection with grid/list views and the detail sheet. */
export function LibraryView({ documents, loading }: { documents: DocumentItem[]; loading: boolean }) {
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('recent')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [detailId, setDetailId] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<DocumentItem | null>(null)
  const deleteDoc = useDeleteDocument()
  const spot = useSpotlightGroup<HTMLDivElement>()

  const counts = useMemo(
    () => ({
      all: documents.length,
      indexed: documents.filter((d) => d.status === 'indexed').length,
      processing: documents.filter((d) => d.status === 'processing').length,
      failed: documents.filter((d) => d.status === 'failed' || d.status === 'error').length,
    }),
    [documents],
  )

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase()
    const list = documents.filter((d) => {
      if (term && !d.filename.toLowerCase().includes(term) && !d.summary.toLowerCase().includes(term)) return false
      if (filter === 'all') return true
      if (filter === 'failed') return d.status === 'failed' || d.status === 'error'
      return d.status === filter
    })
    // Your own documents always come before the shared samples; the chosen sort applies within each group.
    return [...list].sort((a, b) =>
      Number(a.demo) - Number(b.demo) ||
      (sort === 'name'
        ? a.filename.localeCompare(b.filename)
        : sort === 'size'
          ? b.sizeBytes - a.sizeBytes
          : b.uploadedAt.getTime() - a.uploadedAt.getTime()),
    )
  }, [documents, q, filter, sort])

  const detail = documents.find((d) => d.id === detailId) || null
  const handlers = {
    onOpenDetails: (d: DocumentItem) => setDetailId(d.id),
    onRename: (d: DocumentItem) => setRenaming(d),
    onDelete: async (d: DocumentItem) => {
      if (await deleteDoc(d)) setDetailId(null)
    },
  }

  const FILTERS: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'indexed', label: 'Ready' },
    { id: 'processing', label: 'Indexing' },
    { id: 'failed', label: 'Failed' },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter by name or content…"
            className="h-9 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-sm shadow-soft outline-none transition focus:border-ink/40"
            aria-label="Filter documents"
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none">
          <div className="flex rounded-lg bg-surface-2 p-0.5" role="tablist" aria-label="Status">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cn(
                  'flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs transition-all',
                  filter === f.id ? 'bg-card font-medium text-foreground shadow-soft' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {f.label}
                <span className="font-mono text-[10px] tabular-nums text-muted-foreground">{counts[f.id]}</span>
              </button>
            ))}
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="h-8 rounded-lg border border-input bg-card px-2 text-xs shadow-soft outline-none focus:border-ink/40"
            aria-label="Sort"
          >
            <option value="recent">Newest</option>
            <option value="name">Name</option>
            <option value="size">Largest</option>
          </select>
          <div className="flex rounded-lg bg-surface-2 p-0.5">
            {(['grid', 'list'] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                aria-label={`${v} view`}
                aria-pressed={view === v}
                className={cn(
                  'rounded-md p-1.5 transition-all',
                  view === v ? 'bg-card text-foreground shadow-soft' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {v === 'grid' ? <LayoutGrid className="size-4" /> : <List className="size-4" />}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-[214px] animate-pulse rounded-xl border border-border bg-surface" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        documents.length > 0 && (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-14 text-center">
            <SearchX className="size-6 text-muted-foreground" />
            <p className="text-sm font-medium">Nothing matches</p>
            <button
              onClick={() => {
                setQ('')
                setFilter('all')
              }}
              className="text-xs text-foreground underline underline-offset-4"
            >
              Clear filters
            </button>
          </div>
        )
      ) : view === 'grid' ? (
        <div ref={spot} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((d, i) => (
            <div key={d.id} className="animate-in fade-in-0 slide-in-from-bottom-2 fill-mode-both" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
              <DocumentCard doc={d} {...handlers} />
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card p-1 shadow-soft">
          <div className="hidden grid-cols-[auto_1fr_110px_90px_100px_auto] gap-3 px-3 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground sm:grid">
            <span className="w-7" />
            <span>Name</span>
            <span>Status</span>
            <span>Contents</span>
            <span>Added</span>
            <span className="w-16" />
          </div>
          {shown.map((d) => (
            <DocumentRow key={d.id} doc={d} {...handlers} />
          ))}
        </div>
      )}

      <DocumentSheet
        doc={detail}
        open={!!detail}
        onOpenChange={(o) => !o && setDetailId(null)}
        onRename={handlers.onRename}
        onDelete={handlers.onDelete}
      />
      <RenameDialog doc={renaming} open={!!renaming} onOpenChange={(o) => !o && setRenaming(null)} />
    </div>
  )
}
