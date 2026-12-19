'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { ArrowRight, CornerDownLeft, FileText, Loader2, MessageCircle, MessageSquare, Plus, Search, Upload } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWorkspace } from '@/lib/workspace'
import { searchEverything, type SearchResults } from '@/lib/api'
import { plural } from '@/lib/format'
import { FileBadge, Kbd } from '@/components/shared/brand'
import { NAV_ITEMS } from './nav'
import { useFeatures } from '@/lib/features'

interface Item {
  id: string
  group: string
  label: string
  hint?: string
  icon: React.ReactNode
  run: () => void
}

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter()
  const { documents, sessions } = useWorkspace()
  const features = useFeatures()?.features
  const [q, setQ] = useState('')
  const [remote, setRemote] = useState<SearchResults | null>(null)
  const [searching, setSearching] = useState(false)
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) {
      setQ('')
      setRemote(null)
      setActive(0)
    }
  }, [open])

  // Server search (conversations + message text), debounced.
  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) {
      setRemote(null)
      return
    }
    setSearching(true)
    const t = setTimeout(async () => {
      try {
        setRemote(await searchEverything(term))
      } catch {
        setRemote(null)
      } finally {
        setSearching(false)
      }
    }, 220)
    return () => clearTimeout(t)
  }, [q])

  const go = (href: string) => {
    onOpenChange(false)
    router.push(href)
  }

  const items = useMemo<Item[]>(() => {
    const term = q.trim().toLowerCase()
    const match = (s: string) => !term || s.toLowerCase().includes(term)
    const out: Item[] = []

    const actions: Item[] = [
      {
        id: 'new-chat',
        group: 'Actions',
        label: 'New chat',
        icon: <Plus className="size-4" />,
        run: () => {
          sessionStorage.removeItem('documind_session_id')
          go(`/chat?new=${Date.now()}`)
        },
      },
      { id: 'upload', group: 'Actions', label: 'Upload a document', icon: <Upload className="size-4" />, run: () => go('/documents?upload=1') },
      ...NAV_ITEMS.filter((n) => !n.feature || features?.[n.feature]).map((n) => ({
        id: `nav-${n.href}`,
        group: 'Go to',
        label: n.name,
        hint: n.description,
        icon: <n.icon className="size-4" />,
        run: () => go(n.href),
      })),
    ]
    out.push(...actions.filter((a) => match(a.label)))

    documents
      .filter((d) => match(d.filename))
      .slice(0, term ? 8 : 5)
      .forEach((d) =>
        out.push({
          id: `doc-${d.id}`,
          group: 'Documents',
          label: d.filename,
          hint: d.status === 'indexed' ? `${plural(d.pages, 'page')} · ask a question` : 'Still indexing',
          icon: <FileBadge filename={d.filename} type={d.fileType} size="sm" />,
          run: () => go(`/chat?docId=${d.id}`),
        }),
      )

    const sessionIds = new Set<string>()
    sessions
      .filter((s) => match(s.title))
      .slice(0, term ? 6 : 4)
      .forEach((s) => {
        sessionIds.add(s.id)
        out.push({
          id: `ses-${s.id}`,
          group: 'Conversations',
          label: s.title,
          hint: s.documentName,
          icon: <MessageSquare className="size-4" />,
          run: () => go(`/chat?sessionId=${s.id}&docId=${s.documentId}`),
        })
      })

    remote?.messages.forEach((m) => {
      out.push({
        id: `msg-${m.id}`,
        group: 'In messages',
        label: m.preview,
        icon: <MessageCircle className="size-4" />,
        run: () => go(`/chat?sessionId=${m.session_id}&docId=${m.document_id}`),
      })
    })
    remote?.sessions
      .filter((s) => !sessionIds.has(s.id))
      .forEach((s) =>
        out.push({
          id: `rses-${s.id}`,
          group: 'Conversations',
          label: s.title,
          icon: <MessageSquare className="size-4" />,
          run: () => go(`/chat?sessionId=${s.id}&docId=${s.document_id}`),
        }),
      )
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, documents, sessions, remote, features])

  useEffect(() => setActive(0), [q])

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => Math.min(items.length - 1, a + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(0, a - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      items[active]?.run()
    }
  }

  const groups: [string, { item: Item; index: number }[]][] = []
  items.forEach((item, index) => {
    const g = groups.find(([name]) => name === item.group)
    if (g) g[1].push({ item, index })
    else groups.push([item.group, [{ item, index }]])
  })

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/30 duration-150 supports-backdrop-filter:backdrop-blur-sm data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 dark:bg-black/60" />
        <DialogPrimitive.Popup
          className="fixed left-1/2 sheet-in top-[10vh] z-50 w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2 overflow-hidden rounded-3xl border border-border bg-popover text-popover-foreground shadow-float outline-none duration-150 data-closed:animate-out data-closed:fade-out-0"
          aria-label="Search"
        >
          <DialogPrimitive.Title className="sr-only">Search DocuMind</DialogPrimitive.Title>
          <div className="flex items-center gap-4 border-b border-border px-6">
            {searching ? (
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            ) : (
              <Search className="size-5 text-muted-foreground" />
            )}
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Find anything"
              className="h-18 min-w-0 flex-1 bg-transparent text-[22px] tracking-[-0.02em] caret-brand outline-none placeholder:text-muted-foreground"
              role="combobox"
              aria-expanded
              aria-controls="palette-list"
              aria-activedescendant={items[active] ? `pi-${items[active].id}` : undefined}
            />
            <Kbd>Esc</Kbd>
          </div>

          <div ref={listRef} id="palette-list" role="listbox" className="max-h-[min(64vh,520px)] overflow-y-auto p-3 scrollbar-thin">
            {items.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-muted-foreground">
                {searching ? 'Searching…' : <>No results for “{q}”</>}
              </div>
            ) : (
              groups.map(([name, entries]) => (
                <div key={name} className="mb-1">
                  <p className="px-3 pb-1.5 pt-3 text-[13px] text-muted-foreground">
                    {name}
                  </p>
                  {entries.map(({ item, index }) => (
                    <button
                      key={item.id}
                      id={`pi-${item.id}`}
                      data-index={index}
                      role="option"
                      aria-selected={index === active}
                      onMouseMove={() => setActive(index)}
                      onClick={item.run}
                      className={cn(
                        'flex w-full cursor-pointer items-center gap-4 rounded-xl px-3 py-2.5 text-left text-[15px] transition-colors',
                        index === active ? 'bg-accent text-accent-foreground' : 'text-foreground',
                      )}
                    >
                      <span className="flex size-7 shrink-0 items-center justify-center text-muted-foreground">
                        {item.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn('block truncate', index === active && 'w-fit max-w-full bg-[linear-gradient(var(--highlight),var(--highlight))] bg-[length:100%_0.55em] bg-[position:0_82%] bg-no-repeat')}>{item.label}</span>
                        {item.hint && <span className="block truncate text-[13px] text-muted-foreground">{item.hint}</span>}
                      </span>
                      {index === active && <ArrowRight className="size-4 text-muted-foreground" />}
                    </button>
                  ))}
                </div>
              ))
            )}
          </div>

          <div className="flex items-center gap-4 border-t border-border bg-surface/60 px-6 py-3 text-[12px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> navigate
            </span>
            <span className="flex items-center gap-1">
              <Kbd>
                <CornerDownLeft className="size-3" />
              </Kbd>
              open
            </span>
            <span className="ml-auto flex items-center gap-1.5">
              <FileText className="size-3" /> {documents.length} documents
            </span>
          </div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
