'use client'

import '@/components/collections/folder.css'
import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, ChevronLeft, Columns2, FilePlus2, Network, Loader2, MoreHorizontal, Search, Trash2, LogOut, X } from 'lucide-react'
import { toast } from 'sonner'
import { addToCollection, deleteCollection, getCollection, removeFromCollection, searchPassages, updateCollection } from '@/lib/api'
import { plural, timeAgo } from '@/lib/format'
import { useWorkspace } from '@/lib/workspace'
import { useFeature } from '@/lib/features'
import { collectionHref, useCollectionId } from '@/lib/collection-href'
import { compareHref } from '@/components/compare/href'
import { PinButton, PinScope, usePins } from '@/components/notebook/pin-button'
import { cn } from '@/lib/utils'
import { getTeam, removeMember, type Team } from '@/lib/team'
import { Avatar, ShareButton, ShareDialog } from '@/components/collections/share-dialog'
import { CommentButton, CommentScope, Discussion, type CommentPlace } from '@/components/collections/comments'
import { DocumentViewerSheet, type SourceTarget } from '@/components/chat/source-viewer'
import { useConfirm } from '@/components/shared/confirm'
import { FileBadge, Kbd, StatusPill, btn } from '@/components/shared/brand'
import { Page } from '@/components/shared/page'
import { Cover, titleOf } from '@/components/documents/cover'
import { DocumentPicker } from '@/components/collections/document-picker'
import { toneOf } from '@/components/collections/folder'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { CollectionDetail, DocumentItem, PassageHit } from '@/lib/types'

/** the folder's colour, as light on the desk */
const MAT = { clay: '#d4552b', ochre: '#d9b13b', slate: '#4a6a9a', linen: '#c9b994', moss: '#5f8a6c' }

type Doc = CollectionDetail['documentList'][number]

/** 2.1: one collection as a workspace: search across it, ask it, and keep its documents and chats together. */
export default function CollectionPage({ params }: { params: Promise<{ id: string }> }) {
  const id = useCollectionId(use(params).id)
  return id ? <Collection key={id} id={id} /> : null
}

function Collection({ id }: { id: string }) {
  const router = useRouter()
  const confirm = useConfirm()
  const { documents, sessions } = useWorkspace()
  const [c, setC] = useState<CollectionDetail | null>(null)
  const [missing, setMissing] = useState(false)
  const [adding, setAdding] = useState(false)
  const compareOn = useFeature('compare')
  const notebookOn = useFeature('notebook')
  const mapOn = useFeature('concept_map')
  const pinned = (usePins() ?? []).filter((p) => p.collectionId === id).length

  const teamOn = useFeature('team_spaces')
  const [sharing, setSharing] = useState(false)
  const [team, setTeam] = useState<Team | null>(null)
  const [viewing, setViewing] = useState<{ doc: DocumentItem; target: SourceTarget } | null>(null)

  const load = useCallback(
    () =>
      getCollection(id)
        .then((d) => {
          setC(d)
          // the address reads as its name ("/collections/flat-4b-move-290a3d4c"), also after a rename
          const href = collectionHref(d)
          if (window.location.pathname.startsWith('/collections/') && window.location.pathname !== encodeURI(href) && window.location.pathname !== href)
            window.history.replaceState(null, '', href + window.location.hash)
        })
        .catch(() => setMissing(true)),
    [id],
  )
  useEffect(() => {
    load()
  }, [load])

  // 2.3 team spaces: shared when someone else is in it
  const owner = c?.role === 'owner'
  const shared = teamOn && !!c && (c.people > 0 || !owner)
  useEffect(() => {
    if (shared) getTeam(id).then(setTeam).catch(() => {})
  }, [shared, id, c?.people])

  /** Open the original in a side sheet (a teammate's document isn't in this person's library to chat with). */
  const view = (docId: string, target: SourceTarget) => {
    const d = c?.documentList.find((x) => x.id === docId)
    if (!d) return
    setViewing({
      doc: { id: d.id, filename: d.filename, fileType: d.fileType, status: 'indexed', pages: d.pages ?? 1, downloadToken: d.downloadToken } as DocumentItem,
      target,
    })
  }

  const leave = async () => {
    const me = team?.members.find((m) => m.you)
    if (!c || !me?.id) return
    const ok = await confirm({
      title: `Leave “${c.name}”?`,
      description: 'You’ll lose access to it, and any documents you added leave with you. Your comments stay.',
      confirmLabel: 'Leave',
      destructive: true,
    })
    if (!ok) return
    try {
      await removeMember(id, me.id)
      toast.success(`You left “${c.name}”`)
      router.push('/collections')
    } catch (e) {
      toast.error('Could not leave', { description: e instanceof Error ? e.message : undefined })
    }
  }

  const chats = useMemo(
    () => sessions.filter((s) => s.collectionId === id).sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()),
    [sessions, id],
  )
  const ask = `/chat?collection=${id}&new`
  // the compare page picks from this person's own library
  const comparable = (c?.documentList ?? []).filter((d) => d.status === 'indexed' && !d.addedBy)

  const save = async (patch: { name?: string; description?: string }) => {
    if (!c) return
    const before = c
    setC({ ...c, ...patch })
    try {
      setC(await updateCollection(id, patch))
    } catch (e) {
      setC(before)
      toast.error('Could not save', { description: e instanceof Error ? e.message : undefined })
    }
  }

  const remove = async (d: Doc) => {
    if (!c) return
    const before = c
    setC({ ...c, documents: c.documents - 1, documentList: c.documentList.filter((x) => x.id !== d.id) })
    try {
      setC(await removeFromCollection(id, d.id))
      toast.success(`Removed ${d.filename}`, { description: d.addedBy ? `It stays in ${d.addedBy}’s library.` : 'It stays in your library.' })
    } catch (e) {
      setC(before)
      toast.error('Could not remove it', { description: e instanceof Error ? e.message : undefined })
    }
  }

  const destroy = async () => {
    if (!c) return
    const ok = await confirm({
      title: `Delete “${c.name}”?`,
      description: c.people
        ? `${plural(c.people, 'other person loses', 'other people lose')} access, and the discussion is deleted. Everyone’s documents stay in their own library.`
        : 'Only the collection goes. Its documents stay in your library, and its chats stay in History.',
      confirmLabel: 'Delete collection',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteCollection(id)
      toast.success(`Deleted “${c.name}”`)
      router.push('/collections')
    } catch (e) {
      toast.error('Could not delete the collection', { description: e instanceof Error ? e.message : undefined })
    }
  }

  if (missing) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col items-center px-6 py-24 text-center">
        <p className="label-mono">Collections</p>
        <h1 className="mt-3 font-display text-2xl">This collection isn’t here</h1>
        <p className="mt-2 text-sm text-muted-foreground">It may have been deleted, or it belongs to another account.</p>
        <Link href="/collections" className={cn(btn.secondary, 'mt-6')}>
          <ChevronLeft className="size-4" /> All collections
        </Link>
      </div>
    )
  }

  return (
    <PinScope collectionId={id}>
    <CommentScope collectionId={shared ? id : null}>
    <Page>
      <header className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div className="min-w-0">
          <Link href="/collections" transitionTypes={['turn-back']} className="-ml-1 inline-flex items-center gap-1 rounded-md px-1 py-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground">
            <ChevronLeft className="size-3.5" /> Collections
          </Link>
          {c ? (
            <div className="mt-3 tour-fade">
              <InlineText readOnly={!owner} value={c.name} onSave={(name) => name && save({ name })} maxLength={80} ariaLabel="Collection name" className="page-title !leading-[1.15] text-foreground" />
              <InlineText
                readOnly={!owner}
                value={c.description}
                onSave={(description) => save({ description })}
                maxLength={280}
                ariaLabel="Description"
                placeholder="Add a line about what this collection is for"
                className="mt-2 max-w-[40rem] text-[16px] text-muted-foreground"
              />
              {shared && team && (
                <div className="mt-4 flex items-center gap-2.5" title={team.members.map((m) => (m.you ? `${m.name} (you)` : m.name)).join(', ')}>
                  <span className="flex -space-x-1.5">
                    {team.members.slice(0, 5).map((m, i) => (
                      <span key={m.id ?? i} className="rounded-full bg-background ring-2 ring-background">
                        <Avatar name={m.name} className="size-7 text-[11px]" />
                      </span>
                    ))}
                  </span>
                  <span className="text-[13px] text-muted-foreground">
                    {owner ? `Shared with ${plural(c.people, 'person', 'people')}` : `Shared by ${team.members[0]?.name ?? 'its owner'}. You can ${c.role === 'editor' ? 'edit' : 'view'}`}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="h-14 w-[min(26rem,80vw)] animate-pulse rounded-xl border-[1.5px] border-dashed border-border" />
              <div className="h-5 w-64 max-w-full animate-pulse rounded border border-dashed border-border" />
            </div>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {mapOn && c && c.documents > 0 && (
            <Link href={`${collectionHref(c)}/map`} className={cn(btn.secondary, '!h-11')} title="One concept map across these documents">
              <Network className="size-4" /> Map
            </Link>
          )}
          {teamOn && c && <ShareButton role={c.role} people={c.people} onClick={() => setSharing(true)} />}
          <Link href={ask} className={cn(btn.accent, '!h-11 !px-5', !c?.documents && 'pointer-events-none opacity-50')} aria-disabled={!c?.documents}>
            Ask this collection <ArrowRight className="size-4" />
          </Link>
          {c && (c.role !== 'viewer' || shared) && <DropdownMenu>
            <DropdownMenuTrigger className={cn(btn.icon, 'size-11 rounded-full')} aria-label="Collection actions">
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {c.role !== 'viewer' && (
                <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => setAdding(true)}>
                  <FilePlus2 className="size-4" /> Add documents
                </DropdownMenuItem>
              )}
              {owner ? (
                <DropdownMenuItem variant="destructive" className="cursor-pointer gap-2" onClick={destroy}>
                  <Trash2 className="size-4" /> Delete collection
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem variant="destructive" className="cursor-pointer gap-2" onClick={leave}>
                  <LogOut className="size-4" /> Leave collection
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>}
        </div>
      </header>

      {/* ── Search across the collection ── */}
      <PassageSearch collectionId={id} theirs={(docId) => !!c?.documentList.find((d) => d.id === docId)?.addedBy} onView={(h) => view(h.docId, { page: h.page ?? 1, chunkId: h.chunkId })} disabled={!c?.documents} empty={c?.documents === 0} askHref={(q) => `/chat?collection=${id}&new&q=${encodeURIComponent(q)}`} />

      {/* ── What's in it, laid out on the desk ── */}
      <section aria-labelledby="docs-h" className="desk-mat mt-12 rounded-[28px] px-5 pb-9 pt-6 sm:px-9" style={{ ['--mat' as string]: MAT[toneOf(id)] }}>
        <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
          <h2 id="docs-h" className="text-[17px] font-medium">
            {c ? plural(c.documents, 'document') : 'Documents'}
          </h2>
          {c && c.documents > 0 && (
            <span className="flex items-center gap-1">
              {compareOn && comparable.length >= 2 && (
                <Link href={compareHref(comparable[0].id, comparable[1].id)} className={cn(btn.ghost, 'rounded-full')} title="Compare two of these documents side by side">
                  <Columns2 className="size-4" /> Compare two
                </Link>
              )}
              {c.role !== 'viewer' && (
                <button onClick={() => setAdding(true)} className={cn(btn.ghost, 'rounded-full')}>
                  <FilePlus2 className="size-4" /> Add
                </button>
              )}
            </span>
          )}
        </div>
        {!c ? (
          <div className="flex gap-8">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-48 w-36 animate-pulse rounded-md border-[1.5px] border-dashed border-border" style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </div>
        ) : c.documentList.length === 0 ? (
          c.role === 'viewer' ? (
            <p className="py-10 text-[15px] text-muted-foreground">No documents here yet.</p>
          ) : (
            <button onClick={() => setAdding(true)} className="flex w-full flex-col items-center gap-2 rounded-2xl border-[1.5px] border-dashed border-foreground/20 px-6 py-14 text-center transition-colors hover:border-brand">
              <FilePlus2 className="size-6 text-muted-foreground" aria-hidden="true" />
              <span className="font-display text-2xl">Put the first document in</span>
              <span className="max-w-xs text-sm text-muted-foreground">Pick from your library. Search and questions here cover only what this folder holds.</span>
            </button>
          )
        ) : (
          <ul className="flex flex-wrap gap-x-[clamp(1.2rem,2.6vw,2.6rem)] gap-y-9">
            {c.documentList.map((d, i) => {
              const full = documents.find((x) => x.id === d.id) ?? ({ ...d, sizeBytes: 0, pages: d.pages ?? 1, chunks: 0, summary: '', demo: false, uploadedAt: new Date(0) } as unknown as DocumentItem)
              return (
                <li key={d.id} className="drop-in w-[clamp(7.6rem,38vw,10rem)]" style={{ ['--i' as string]: i }}>
                  <div className="group relative">
                    <div className="spread-sheet relative" style={{ ['--r' as string]: `${[-2.4, 1.4, -0.8, 2.2, -1.6][i % 5]}deg` }}>
                      <Cover doc={full} />
                    </div>
                    {d.addedBy ? (
                      <button onClick={() => view(d.id, { page: 1 })} className="absolute inset-0 z-[1] cursor-pointer rounded-md" aria-label={`Open ${d.filename}`} />
                    ) : (
                      <Link href={`/chat?docId=${d.id}&new`} className="absolute inset-0 z-[1] rounded-md" aria-label={`Ask about ${d.filename}`} />
                    )}
                    {(owner || d.mine) && (
                      <button
                        onClick={() => remove(d)}
                        className="absolute -right-2.5 -top-2.5 z-[2] flex size-7 items-center justify-center rounded-full bg-ink text-ink-foreground shadow-raised transition hover:bg-destructive hover:text-white focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100"
                        aria-label={`Remove ${d.filename} from this collection`}
                        title="Take it out of this collection"
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                    <p className="mt-4 line-clamp-2 text-[13.5px] font-medium leading-snug group-hover:text-brand" title={d.filename}>
                      {titleOf(d.filename)}
                    </p>
                    <p className="mt-0.5 text-[12px] text-muted-foreground">
                      {d.status === 'indexed' ? plural(d.pages ?? 0, 'page') : <StatusPill status={d.status} />}
                      {d.addedBy && `, from ${d.addedBy}`}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <div className="mt-16 grid gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section aria-labelledby="chats-h" className="min-w-0">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="chats-h" className="font-display text-[clamp(1.5rem,1.1rem+1.2vw,2.1rem)]">Asked here</h2>
            {c && c.documents > 0 && (
              <Link href={ask} className="group inline-flex items-center gap-1.5 text-[14px] font-medium hover:text-brand">
                New chat <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>
            )}
          </div>
          {chats.length === 0 ? (
            <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted-foreground">
              Questions you ask this collection are kept here, each answer naming the file and page it used.{shared ? ' Only you see them.' : ''}
            </p>
          ) : (
            <ul className="mt-3">
              {chats.slice(0, 8).map((s) => (
                <li key={s.id} className="border-t border-border first:border-t-0">
                  <Link href={`/chat?sessionId=${s.id}`} className="group flex items-baseline gap-5 py-3.5">
                    <span className="min-w-0 flex-1 text-[16px] leading-snug transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover:translate-x-1.5 group-hover:text-brand">{s.title}</span>
                    <span className="shrink-0 text-[13px] text-muted-foreground">{timeAgo(s.updatedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="min-w-0 space-y-12">
          {notebookOn && (
            <section>
              <h2 className="font-display text-[clamp(1.5rem,1.1rem+1.2vw,2.1rem)]">Pinned</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
                {pinned ? `${plural(pinned, 'answer or passage', 'answers and passages')} from here, ready to write up as a cited report.` : 'Pin an answer or a passage from here and it’s kept for you.'}
              </p>
              <Link href={`/notebook?collection=${id}`} className="group mt-3 inline-flex items-center gap-1.5 text-[14px] font-medium hover:text-brand">
                Open the notebook <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </section>
          )}
          {shared && <Discussion collectionId={id} onOpen={(p: CommentPlace) => view(p.docId, { page: p.page ?? 1, ...(p.chunkId != null && { chunkId: p.chunkId }) })} />}
        </div>
      </div>

      {c && (
        <AddDialog
          open={adding}
          onOpenChange={setAdding}
          documents={documents}
          existing={c.documentList.map((d) => d.id)}
          onAdd={async (ids) => {
            const next = await addToCollection(id, ids)
            setC(next)
            toast.success(`Added ${plural(ids.length, 'document')}`)
          }}
          shared={shared}
        />
      )}
      {c && teamOn && owner && <ShareDialog id={id} collectionName={c.name} documents={c.documents} open={sharing} onOpenChange={(o) => { setSharing(o); if (!o) load() }} onChanged={load} />}
      <DocumentViewerSheet doc={viewing?.doc ?? null} target={viewing?.target ?? { page: 1 }} onClose={() => setViewing(null)} />
    </Page>
    </CommentScope>
    </PinScope>
  )
}

/** Text that reads as a heading until clicked, then edits in place; Enter or leaving it saves, Escape cancels. */
function InlineText({
  value,
  onSave,
  maxLength,
  ariaLabel,
  placeholder,
  className,
  readOnly = false,
}: {
  readOnly?: boolean
  value: string
  onSave: (v: string) => void
  maxLength: number
  ariaLabel: string
  placeholder?: string
  className?: string
}) {
  const [draft, setDraft] = useState(value)
  const cancelled = useRef(false)
  useEffect(() => setDraft(value), [value])
  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false
      setDraft(value)
      return
    }
    const v = draft.trim()
    if (v !== value) onSave(v)
    if (!v && !placeholder) setDraft(value)
  }
  if (readOnly) return value ? <p className={cn('break-words', className)}>{value}</p> : null
  return (
    <input
      value={draft}
      maxLength={maxLength}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          cancelled.current = true
          e.currentTarget.blur()
        }
      }}
      className={cn(
        '-mx-1.5 block w-[calc(100%+0.75rem)] truncate rounded-md bg-transparent px-1.5 outline-none transition-colors placeholder:text-muted-foreground/50 hover:bg-foreground/5 focus:bg-foreground/5',
        className,
      )}
    />
  )
}

function PassageSearch({
  collectionId,
  disabled,
  empty,
  askHref,
  theirs,
  onView,
}: {
  /** the document is a teammate's: its results open in the viewer */
  theirs: (docId: string) => boolean
  onView: (h: PassageHit) => void
  collectionId: string
  disabled: boolean
  empty: boolean
  askHref: (q: string) => string
}) {
  const [q, setQ] = useState('')
  const [state, setState] = useState<{ q: string; hits: PassageHit[]; ms: number } | null>(null)
  const [loading, setLoading] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const seq = useRef(0)

  // "/" jumps to search, as in most workspaces
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === '/' && !/INPUT|TEXTAREA/.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) {
      setState(null)
      setLoading(false)
      return
    }
    const n = ++seq.current
    setLoading(true)
    const t = setTimeout(() => {
      searchPassages(term, collectionId, 12)
        .then((r) => n === seq.current && setState({ q: term, hits: r.results, ms: r.ms }))
        .catch(() => n === seq.current && setState({ q: term, hits: [], ms: 0 }))
        .finally(() => n === seq.current && setLoading(false))
    }, 280)
    return () => clearTimeout(t)
  }, [q, collectionId])

  const docsHit = state ? new Set(state.hits.map((h) => h.docId)).size : 0

  return (
    <section className="mt-10" aria-label="Search this collection">
      <label className={cn('big-search flex items-center gap-4 pb-1', disabled && 'opacity-50')}>
        {loading ? <Loader2 className="size-5 shrink-0 animate-spin text-muted-foreground" /> : <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
        <input
          ref={input}
          value={q}
          disabled={disabled}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setQ('')}
          placeholder={empty ? 'Add documents to search them' : 'Search every page in here'}
          aria-label="Search this collection"
          className="h-14 min-w-0 flex-1 text-[clamp(1.15rem,1rem+0.8vw,1.6rem)] tracking-[-0.02em] placeholder:text-muted-foreground/60"
        />
        {q ? (
          <button onClick={() => setQ('')} className={btn.icon} aria-label="Clear search">
            <X />
          </button>
        ) : (
          <Kbd className="hidden sm:inline-flex">/</Kbd>
        )}
      </label>

      {state && (
        <div className="mt-4 animate-in fade-in-0 slide-in-from-top-1 duration-200">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 text-[13px] text-muted-foreground">
            <span className="tabular-nums">
              {state.hits.length
                ? `${plural(state.hits.length, 'passage')} in ${plural(docsHit, 'document')} · ${(state.ms / 1000).toFixed(1)} s`
                : `Nothing in this collection matches “${state.q}”.`}
            </span>
            <Link href={askHref(state.q)} className="group inline-flex items-center gap-1 font-medium text-foreground">
              Ask it as a question <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
          {state.hits.length > 0 && (
            <div className="divide-y divide-border">
              {state.hits.map((h, i) => (
                <div
                  key={`${h.docId}-${h.chunkId}`}
                  className="stagger-in group relative flex gap-4 py-5"
                  style={{ ['--i' as string]: i }}
                >
                  {theirs(h.docId) ? (
                    <button onClick={() => onView(h)} className="absolute inset-0" aria-label={`Open ${h.docName}`} />
                  ) : (
                    <Link href={`/chat?docId=${h.docId}&new`} className="absolute inset-0" aria-label={`Ask about ${h.docName}`} />
                  )}
                  <FileBadge filename={h.docName} size="sm" className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="truncate font-medium text-foreground/85">{h.docName}</span>
                      {h.page != null && <span className="shrink-0 rounded border border-border px-1.5 py-px font-mono text-[10px] tabular-nums">p. {h.page}</span>}
                    </p>
                    <p className="mt-1.5 line-clamp-3 max-w-[52rem] text-[15px] leading-relaxed text-muted-foreground group-hover:text-foreground">
                      <Highlight text={h.snippet} query={state.q} />
                    </p>
                  </div>
                  <CommentButton
                    docId={h.docId}
                    chunkId={h.chunkId}
                    quote={h.snippet}
                    className="relative z-[1] -mr-2 -mt-1 shrink-0 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
                  />
                  <PinButton
                    target={{ kind: 'passage', docId: h.docId, chunkId: h.chunkId }}
                    className="relative z-[1] -mr-1.5 -mt-1 shrink-0 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-hover:opacity-100 aria-pressed:opacity-100"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

const STOP = new Set(['the', 'and', 'for', 'are', 'was', 'what', 'who', 'how', 'why', 'with', 'this', 'that', 'from', 'does', 'did', 'have', 'has'])

/** Marks the query's words in a snippet with the app's highlighter stroke. */
function Highlight({ text, query }: { text: string; query: string }) {
  const words = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])].filter((w) => !STOP.has(w))
  if (!words.length) return <>{text}</>
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'giu')
  return (
    <>
      {text.split(re).map((part, i) =>
        i % 2 ? (
          <mark key={i} className="mark-highlight bg-transparent text-foreground">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  )
}

function AddDialog({
  open,
  onOpenChange,
  documents,
  existing,
  onAdd,
  shared,
}: {
  shared: boolean
  open: boolean
  onOpenChange: (o: boolean) => void
  documents: ReturnType<typeof useWorkspace>['documents']
  existing: string[]
  onAdd: (ids: string[]) => Promise<void>
}) {
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) setPicked([])
  }, [open])

  const add = async () => {
    setBusy(true)
    try {
      await onAdd(picked)
      onOpenChange(false)
    } catch (e) {
      toast.error('Could not add them', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-[1.7rem]">Add documents</DialogTitle>
          <DialogDescription>
            {shared
              ? 'Everyone in this collection will be able to read them. They stay in your library, and you can take them out any time.'
              : 'They stay in your library too; a document can belong to several collections.'}
          </DialogDescription>
        </DialogHeader>
        <DocumentPicker documents={documents} selected={picked} onChange={setPicked} exclude={existing} />
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs tabular-nums text-muted-foreground">{picked.length ? `${plural(picked.length, 'document')} selected` : ''}</span>
          <div className="flex gap-2">
            <button onClick={() => onOpenChange(false)} className={btn.ghost}>
              Cancel
            </button>
            <button onClick={add} disabled={!picked.length || busy} className={cn(btn.primary, 'disabled:pointer-events-none disabled:opacity-50')}>
              {busy && <Loader2 className="size-4 animate-spin" />} Add{picked.length ? ` ${picked.length}` : ''}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
