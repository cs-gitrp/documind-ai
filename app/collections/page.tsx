'use client'

import '@/components/collections/folder.css'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2, MoreHorizontal, Plus, Search, Trash2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { createCollection, deleteCollection, listCollections } from '@/lib/api'
import { useFeature, useFeatures } from '@/lib/features'
import { plural, timeAgo } from '@/lib/format'
import { useWorkspace } from '@/lib/workspace'
import { cn } from '@/lib/utils'
import { useConfirm } from '@/components/shared/confirm'
import { collectionHref } from '@/lib/collection-href'
import { btn } from '@/components/shared/brand'
import { Blank, Page, PageTitle } from '@/components/shared/page'
import { titleOf } from '@/components/documents/cover'
import { DocumentPicker } from '@/components/collections/document-picker'
import { Folder } from '@/components/collections/folder'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { CollectionItem, DocumentItem } from '@/lib/types'

/** 2.1: collections, named sets of documents to search and ask across together. */
export default function CollectionsPage() {
  const features = useFeatures()
  const enabled = useFeature('collections')
  const { documents, sessions } = useWorkspace()
  const confirm = useConfirm()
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
    <Page>
      <PageTitle
        title={'Things that\n*belong* together'}
        actions={
          enabled && items?.length ? (
            <>
              {items.length > 6 && (
                <label className="flex h-11 items-center gap-2 rounded-full border border-border bg-card px-4 focus-within:border-foreground/30">
                  <Search className="size-4 text-muted-foreground" aria-hidden="true" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a collection" className="w-36 min-w-0 bg-transparent text-sm outline-none" />
                </label>
              )}
              <button onClick={() => setCreating(true)} className={cn(btn.accent, '!h-12 !px-6 text-[15px]')}>
                <Plus /> New collection
              </button>
            </>
          ) : null
        }
      >
        Keep a deal, a course or a policy set in one folder. Ask it one question, and every file inside answers.
      </PageTitle>

      <div className="mt-14">
        {features && !enabled ? (
          <Blank className="text-sm text-muted-foreground">This server doesn’t offer collections yet.</Blank>
        ) : items === null ? (
          <ul className={GRID} aria-busy="true" aria-label="Loading collections">
            {[0, 1, 2].map((i) => (
              <li key={i} className="animate-pulse" style={{ animationDelay: `${i * 140}ms` }}>
                <Folder id="" docs={[]} blank />
              </li>
            ))}
          </ul>
        ) : items.length === 0 ? (
          <FirstFolder onCreate={() => setCreating(true)} documents={documents} />
        ) : (
          <ul className={GRID}>
            {shown.map((c, i) => (
              <li key={c.id} className="drop-in" style={{ ['--i' as string]: i }}>
                <FolderCard c={c} docs={c.documentIds.map((id) => byId.get(id)).filter((d): d is DocumentItem => !!d)} chats={chats.get(c.id) ?? 0} onDelete={() => remove(c)} />
              </li>
            ))}
            {!q && (
              <li className="drop-in" style={{ ['--i' as string]: shown.length }}>
                <button onClick={() => setCreating(true)} className="group block w-full cursor-pointer text-left">
                  <Folder id="" docs={[]} blank>
                    <span className="inline-flex items-center gap-2 text-[17px] font-medium">
                      <Plus className="size-5" /> New collection
                    </span>
                  </Folder>
                </button>
              </li>
            )}
            {q && shown.length === 0 && <li className="text-[15px] text-muted-foreground">No collection matches “{q}”.</li>}
          </ul>
        )}
      </div>

      <CreateDialog open={creating} onOpenChange={setCreating} documents={documents} onCreated={load} />
    </Page>
  )
}

const GRID = 'grid gap-x-[clamp(1.5rem,3vw,3rem)] gap-y-12 sm:grid-cols-2 xl:grid-cols-3'

function FolderCard({ c, docs, chats, onDelete }: { c: CollectionItem; docs: DocumentItem[]; chats: number; onDelete: () => void }) {
  return (
    <article className="group relative">
      <Folder id={c.id} docs={docs}>
        <h2 className="truncate font-display text-[clamp(1.5rem,1.1rem+1.1vw,2.1rem)]" title={c.name}>
          {c.name}
        </h2>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 text-[13px] tabular-nums opacity-80">
          <span>{plural(c.documents, 'document')}</span>
          {chats > 0 && <span>{plural(chats, 'chat')}</span>}
          {(c.people > 0 || c.role !== 'owner') && (
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-3.5" aria-hidden="true" /> {c.role === 'owner' ? plural(c.people + 1, 'person', 'people') : 'Shared with you'}
            </span>
          )}
        </p>
      </Folder>
      <Link href={collectionHref(c)} className="absolute inset-0 rounded-2xl" aria-label={`Open ${c.name}`} />
      <div className="relative mt-4 flex items-start gap-3 px-1">
        <p className="pointer-events-none line-clamp-2 min-w-0 flex-1 text-[14px] leading-relaxed text-muted-foreground">
          {c.description || (docs.length ? docs.map((d) => titleOf(d.filename)).join(', ') : c.documents ? 'Documents shared by your team.' : 'Nothing in it yet.')}
        </p>
        {c.unread > 0 && <span className="shrink-0 rounded-full bg-brand px-2.5 py-0.5 text-[12px] font-medium text-brand-foreground">{plural(c.unread, 'new comment')}</span>}
        <span className="pointer-events-none shrink-0 pt-px text-[13px] text-muted-foreground" title={c.updatedAt.toLocaleString()}>
          {timeAgo(c.updatedAt)}
        </span>
        {c.role === 'owner' && (
          <DropdownMenu>
            <DropdownMenuTrigger className="-my-1 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-accent hover:text-foreground" aria-label={`Actions for ${c.name}`}>
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem variant="destructive" className="cursor-pointer gap-2" onClick={onDelete}>
                <Trash2 className="size-4" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </article>
  )
}

/** Nothing yet: an empty folder, and what goes in it. */
function FirstFolder({ onCreate, documents }: { onCreate: () => void; documents: DocumentItem[] }) {
  const ready = documents.length > 0
  return (
    <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <div className="group">
        <Folder id="first" docs={documents.slice(0, 3)} blank={!ready}>
          <p className="font-display text-[1.7rem]">Your first folder</p>
        </Folder>
      </div>
      <div className="max-w-md">
        <p className="text-[17px] leading-relaxed">
          Put a contract next to its amendments, or a syllabus next to its readings. One question then searches all of them, and every answer names the file and the page.
        </p>
        <div className="mt-7">
          {ready ? (
            <button onClick={onCreate} className={cn(btn.accent, '!h-12 !px-6 text-[15px]')}>
              <Plus /> New collection
            </button>
          ) : (
            <Link href="/documents?upload=1" className={cn(btn.accent, '!h-12 !px-6 text-[15px]')}>
              Add documents first
            </Link>
          )}
        </div>
      </div>
    </div>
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
      <DialogContent className="gap-5 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="label-mono !font-normal">New collection</DialogTitle>
          <DialogDescription className="sr-only">Name it and pick its documents. You can add or remove documents any time.</DialogDescription>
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
              placeholder="Name it"
              aria-label="Collection name"
              className="w-full border-b border-border bg-transparent pb-2 font-display text-[clamp(1.9rem,1.4rem+1.6vw,2.6rem)] caret-brand outline-none transition placeholder:text-muted-foreground/40 focus:border-brand"
            />
            <input
              value={description}
              maxLength={280}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What it’s for (optional)"
              aria-label="Description"
              className="w-full bg-transparent py-1 text-[15px] outline-none placeholder:text-muted-foreground/60"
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
