'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FolderPlus, Loader2, MessageSquare, MoreHorizontal, Search, Trash2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { createCollection, deleteCollection, listCollections } from '@/lib/api'
import { useFeature, useFeatures } from '@/lib/features'
import { plural, timeAgo } from '@/lib/format'
import { useSpotlightGroup } from '@/lib/motion'
import { useWorkspace } from '@/lib/workspace'
import { cn } from '@/lib/utils'
import { useConfirm } from '@/components/shared/confirm'
import { collectionHref } from '@/lib/collection-href'
import { PageHeader, Panel, btn } from '@/components/shared/brand'
import { DocumentPicker, FileStack } from '@/components/collections/document-picker'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { CollectionItem, DocumentItem } from '@/lib/types'

/** 2.1: collections, named sets of documents to search and ask across together. */
export default function CollectionsPage() {
  const features = useFeatures()
  const enabled = useFeature('collections')
  const { documents, sessions } = useWorkspace()
  const confirm = useConfirm()
  const spot = useSpotlightGroup<HTMLUListElement>()
  const [items, setItems] = useState<CollectionItem[] | null>(null)
  const [creating, setCreating] = useState(false)
  const [q, setQ] = useState('')

  const load = () => listCollections().then(setItems).catch(() => setItems([]))
  useEffect(() => {
    if (enabled) load()
  }, [enabled])

  const byId = useMemo(() => new Map(documents.map((d) => [d.id, d])), [documents])
  const chats = useMemo(() => {
    const n = new Map<string, number>()
    for (const s of sessions) if (s.collectionId) n.set(s.collectionId, (n.get(s.collectionId) ?? 0) + 1)
    return n
  }, [sessions])

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (items ?? []).filter((c) => !term || c.name.toLowerCase().includes(term) || c.description.toLowerCase().includes(term))
  }, [items, q])

  const remove = async (c: CollectionItem) => {
    const ok = await confirm({
      title: `Delete “${c.name}”?`,
      description: 'Only the collection goes. Its documents stay in your library, and its chats stay in History.',
      confirmLabel: 'Delete collection',
      destructive: true,
    })
    if (!ok) return
    setItems((prev) => prev?.filter((x) => x.id !== c.id) ?? null)
    try {
      await deleteCollection(c.id)
      toast.success(`Deleted “${c.name}”`)
    } catch (e) {
      toast.error('Could not delete the collection', { description: e instanceof Error ? e.message : undefined })
      load()
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-10">
      <PageHeader
        eyebrow="Workspace"
        title="Collections"
        description="Keep the documents that belong together in one place: a deal, a course, a policy set. Search them at once, ask across them, and every answer names the file it came from."
        actions={
          enabled && items?.length ? (
            <button onClick={() => setCreating(true)} className={btn.primary}>
              <FolderPlus className="size-4" /> New collection
            </button>
          ) : null
        }
      />

      {features && !enabled ? (
        <Panel className="px-6 py-10 text-center text-sm text-muted-foreground">This server doesn’t offer collections yet.</Panel>
      ) : items === null ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading collections">
          {Array.from({ length: 3 }).map((_, i) => (
            <li key={i} className="h-[11.5rem] animate-pulse rounded-xl border border-border bg-card/60" style={{ animationDelay: `${i * 120}ms` }} />
          ))}
        </ul>
      ) : items.length === 0 ? (
        <EmptyState onCreate={() => setCreating(true)} hasDocuments={documents.length > 0} />
      ) : (
        <div className="space-y-4">
          {items.length > 6 && (
            <label className="flex h-9 max-w-xs items-center gap-2 rounded-lg border border-border bg-card px-3 shadow-soft focus-within:border-ink/40">
              <Search className="size-4 text-muted-foreground" aria-hidden="true" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a collection" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
            </label>
          )}
          <ul ref={spot} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((c, i) => (
              <li key={c.id} className="animate-in fade-in-0 slide-in-from-bottom-1 fill-mode-both" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                <CollectionCard
                  c={c}
                  docs={c.documentIds.map((id) => byId.get(id)).filter((d): d is DocumentItem => !!d)}
                  chats={chats.get(c.id) ?? 0}
                  onDelete={() => remove(c)}
                />
              </li>
            ))}
            {!q && (
              <li>
                <button
                  onClick={() => setCreating(true)}
                  className="flex h-full min-h-[11.5rem] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border text-sm text-muted-foreground transition-colors hover:border-ink/30 hover:bg-surface hover:text-foreground"
                >
                  <FolderPlus className="size-5" aria-hidden="true" />
                  New collection
                </button>
              </li>
            )}
          </ul>
          {q && shown.length === 0 && <p className="text-sm text-muted-foreground">No collection matches “{q}”.</p>}
        </div>
      )}

      <CreateDialog open={creating} onOpenChange={setCreating} documents={documents} onCreated={load} />
    </div>
  )
}

function CollectionCard({ c, docs, chats, onDelete }: { c: CollectionItem; docs: DocumentItem[]; chats: number; onDelete: () => void }) {
  return (
    <Panel interactive className="group flex h-full min-h-[11.5rem] flex-col p-5 hover:-translate-y-0.5">
      <Link href={collectionHref(c)} className="absolute inset-0 z-[1] rounded-xl" aria-label={`Open ${c.name}`} />
      <div className="flex items-start justify-between gap-3">
        {docs.length ? (
          <FileStack docs={docs} size="lg" />
        ) : (
          <span className="flex h-14 w-11 items-center justify-center rounded-[6px] border border-dashed border-border text-muted-foreground/60" aria-hidden="true">
            +
          </span>
        )}
        {c.role === 'owner' && <DropdownMenu>
          <DropdownMenuTrigger
            className="relative z-[2] -mr-1.5 -mt-1.5 inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:opacity-100 data-[popup-open]:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
            aria-label={`Actions for ${c.name}`}
          >
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem variant="destructive" className="cursor-pointer gap-2" onClick={onDelete}>
              <Trash2 className="size-4" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>}
      </div>

      <h2 className="mt-5 truncate text-[15px] font-medium text-foreground" title={c.name}>
        {c.name}
      </h2>
      <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-[13px] leading-5 text-muted-foreground">
        {c.description || (docs.length ? docs.map((d) => d.filename).join(', ') : c.documents ? 'Documents shared by your team.' : 'No documents yet. Open it to add some.')}
      </p>

      <div className="mt-auto flex items-center gap-3 pt-4 text-xs tabular-nums text-muted-foreground">
        <span>{plural(c.documents, 'document')}</span>
        {chats > 0 && (
          <span className="inline-flex items-center gap-1" title={plural(chats, 'chat')}>
            <MessageSquare className="size-3" aria-hidden="true" /> {chats}
          </span>
        )}
        {(c.people > 0 || c.role !== 'owner') && (
          <span className="inline-flex items-center gap-1" title={c.role === 'owner' ? `Shared with ${plural(c.people, 'person', 'people')}` : 'Shared with you'}>
            <Users className="size-3" aria-hidden="true" /> {c.role === 'owner' ? c.people + 1 : 'Shared with you'}
          </span>
        )}
        {c.unread > 0 && <span className="rounded-full bg-ink px-1.5 text-[11px] font-medium text-ink-foreground">{plural(c.unread, 'new comment')}</span>}
        <span className="ml-auto" title={c.updatedAt.toLocaleString()}>
          {timeAgo(c.updatedAt)}
        </span>
      </div>
    </Panel>
  )
}

function EmptyState({ onCreate, hasDocuments }: { onCreate: () => void; hasDocuments: boolean }) {
  return (
    <Panel className="relative overflow-hidden px-6 py-16 text-center sm:py-20">
      {/* three loose pages settling into one stack: what a collection is, without a word */}
      <div className="mx-auto mb-7 flex h-16 w-28 items-end justify-center" aria-hidden="true">
        {[-12, 0, 12].map((r, i) => (
          <span
            key={i}
            className="-mx-2.5 h-14 w-11 rounded-[6px] border border-border bg-card shadow-raised animate-in fade-in-0 slide-in-from-bottom-2 fill-mode-both"
            style={{ rotate: `${r}deg`, translate: `0 ${i === 1 ? -6 : 0}px`, animationDelay: `${i * 90}ms`, zIndex: i === 1 ? 2 : 1 }}
          >
            <span className="mx-2 mt-3 block space-y-1">
              <span className="block h-px bg-muted-foreground/30" />
              <span className={cn('block h-[3px] w-4/5 rounded-full', i === 1 ? 'bg-highlight' : 'bg-muted-foreground/20')} />
              <span className="block h-px w-3/5 bg-muted-foreground/30" />
            </span>
          </span>
        ))}
      </div>
      <h2 className="font-display text-2xl text-foreground">Start your first collection</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        Put a contract next to its amendments, or a syllabus next to its readings. One question then searches all of them, and every answer cites the file and page.
      </p>
      <div className="mt-6 flex justify-center">
        {hasDocuments ? (
          <button onClick={onCreate} className={btn.primary}>
            <FolderPlus className="size-4" /> New collection
          </button>
        ) : (
          <Link href="/documents?upload=1" className={btn.primary}>
            Upload documents first
          </Link>
        )}
      </div>
    </Panel>
  )
}

function CreateDialog({
  open,
  onOpenChange,
  documents,
  onCreated,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  documents: DocumentItem[]
  onCreated: () => void
}) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) {
      setName('')
      setDescription('')
      setPicked([])
    }
  }, [open])

  const create = async () => {
    if (!name.trim() || busy) return
    setBusy(true)
    try {
      const c = await createCollection(name.trim(), picked, description.trim())
      onOpenChange(false)
      onCreated()
      router.push(collectionHref(c))
    } catch (e) {
      toast.error('Could not create the collection', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">New collection</DialogTitle>
          <DialogDescription>Name it and pick its documents. You can add or remove documents any time.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            create()
          }}
        >
          <div className="space-y-2.5">
            <input
              autoFocus
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name, e.g. Office lease 2026"
              aria-label="Collection name"
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-[15px] font-medium outline-none transition placeholder:font-normal placeholder:text-muted-foreground/70 focus:border-ink/40"
            />
            <input
              value={description}
              maxLength={280}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What it’s for (optional)"
              aria-label="Description"
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-ink/40"
            />
          </div>
          <DocumentPicker documents={documents} selected={picked} onChange={setPicked} />
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs tabular-nums text-muted-foreground">{picked.length ? `${plural(picked.length, 'document')} selected` : 'You can start empty'}</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => onOpenChange(false)} className={btn.ghost}>
                Cancel
              </button>
              <button type="submit" disabled={!name.trim() || busy} className={cn(btn.primary, 'disabled:pointer-events-none disabled:opacity-50')}>
                {busy && <Loader2 className="size-4 animate-spin" />} Create
              </button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
