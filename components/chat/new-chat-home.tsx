'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check, FileText, Library, Link2, Loader2, PanelLeft, Paperclip, Plus, Search, X } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { getConnectors, getNotionPages, importDocumentFromDrive, importDocumentFromDropbox, importDocumentFromUrl, importNotionPage, type ConnectorInfo, type NotionHit } from '@/lib/api'
import type { DocumentItem } from '@/lib/types'
import { useFeature } from '@/lib/features'
import { useWorkspace } from '@/lib/workspace'
import { driveConfigured, pickFromDrive, preloadDrive } from '@/lib/google-drive'
import { dropboxConfigured, dropboxReady, pickFromDropbox, preloadDropbox } from '@/lib/dropbox'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { FileBadge, btn } from '@/components/shared/brand'
import { Cover, titleOf } from '@/components/documents/cover'
import { AppIcon } from '@/components/connectors/app-icon'
import { Rise } from '@/components/shared/rise'
import { BlankSheet, type Sending } from './blank-sheet'
import { DotField } from './dot-field'

/** Where the apps float around the greeting (percent of the stage), left side then right side. */
const SPOTS = [
  { x: 12, y: 16 }, { x: 6, y: 40 }, { x: 13, y: 62 },
  { x: 88, y: 15 }, { x: 94, y: 39 }, { x: 87, y: 61 },
]
const FLOATING = ['notion', 'drive', 'dropbox', 'linear', 'atlassian', 'extension', 'web', 'github']
const LABEL: Record<string, string> = {
  notion: 'Notion', drive: 'Google Drive', dropbox: 'Dropbox', linear: 'Linear', atlassian: 'Jira and Confluence',
  extension: 'Browser extension', web: 'Web link', github: 'GitHub', calendar: 'Google Calendar',
}

/** What pressing an app does, in words: the hover label, and what stands under it while nothing is added yet. */
const says = (id: string, live: boolean) =>
  id === 'extension' ? 'Ask from any page' : id === 'web' ? 'Add a web link' : `${live ? 'Add from' : 'Connect'} ${LABEL[id]}`

type Picker = 'library' | 'notion' | 'link' | null

/**
 * The new chat: no document picked in advance. Ask across everything, or add what this chat should focus on:
 * a file, a link, Drive or Dropbox files, Notion pages, or documents already in the library.
 * While nothing of theirs is here (`fresh`) the same page says what to bring: a place in the hand, and the apps by name.
 */
export function NewChatHome({
  scope,
  onScope,
  composer,
  fresh,
  held,
  sending,
  onUpload,
  onFocus,
  onThreads,
}: {
  scope: string[]
  onScope: (ids: string[]) => void
  composer: React.ReactNode
  /** nothing of theirs is in the library yet (the samples don't count) */
  fresh: boolean
  /** files being held over the page */
  held: number
  sending: Sending | null
  /** choose files */
  onUpload: () => void
  /** put the cursor in the question */
  onFocus: () => void
  /** show the conversations again, while they're hidden */
  onThreads?: () => void
}) {
  const { documents, refresh, loading } = useWorkspace()
  const router = useRouter()
  const ready = useMemo(() => documents.filter((d) => d.status === 'indexed'), [documents])
  const [apps, setApps] = useState<ConnectorInfo[]>([])
  const [picker, setPicker] = useState<Picker>(null)
  const urlOn = useFeature('url_import')
  const driveOn = useFeature('drive_import') && driveConfigured
  const dropboxOn = useFeature('dropbox_import') && dropboxConfigured

  useEffect(() => {
    getConnectors().then((d) => setApps(d?.connectors ?? []))
    if (driveOn) preloadDrive().catch(() => {})
    if (dropboxOn) preloadDropbox().catch(() => {})
  }, [driveOn, dropboxOn])

  const byId = Object.fromEntries(apps.map((a) => [a.id, a]))
  const notionOn = !!byId.notion?.connected
  const appsOn = ['notion', 'linear', 'atlassian', 'calendar', 'github'].filter((id) => byId[id]?.connected)
  const add = (id: string) => onScope(scope.includes(id) ? scope : [...scope, id])
  const added = async (p: Promise<{ id: string }>, label: string) => {
    try {
      const r = await p
      add(r.id)
      refresh()
    } catch (e) {
      toast.error(`${label} couldn’t be added`, { description: e instanceof Error ? e.message : undefined })
    }
  }

  const fromDrive = async () => {
    try {
      const picked = await pickFromDrive()
      if (!picked) return
      for (const f of picked.files) await added(importDocumentFromDrive(f.id, picked.token), f.name)
    } catch (e) {
      toast.error('Google Drive didn’t open', { description: e instanceof Error ? e.message : undefined })
    }
  }
  const fromDropbox = async () => {
    if (!dropboxReady()) return toast.message('Dropbox is still loading', { description: 'Try again in a moment.' })
    try {
      const picked = await pickFromDropbox()
      for (const f of picked ?? []) await added(importDocumentFromDropbox(f.link, f.name), f.name)
    } catch (e) {
      toast.error('Dropbox didn’t open', { description: e instanceof Error ? e.message : undefined })
    }
  }

  const openApp = (id: string) => {
    const a = byId[id]
    if (id === 'notion' && a?.connected) return setPicker('notion')
    if (id === 'drive' && driveOn) return void fromDrive()
    if (id === 'dropbox' && dropboxOn) return void fromDropbox()
    if (id === 'web' && urlOn) return setPicker('link')
    router.push(id === 'extension' ? '/extension' : `/connectors?connector=${id}`)
  }

  const chosen = scope.map((id) => documents.find((d) => d.id === id)).filter(Boolean) as DocumentItem[]
  // The first document takes the blank sheet's place, and keeps it for as long as this page is open.
  const [began, setBegan] = useState(false)
  if (fresh && !began) setBegan(true)
  const first = began ? chosen.find((d) => !d.demo) : undefined
  const open = fresh || !!first || (began && !!sending)
  const recent = ready.filter((d) => !scope.includes(d.id)).slice(0, open ? 2 : 7)
  const samples = ready.filter((d) => d.demo).length
  const named = fresh && apps.length > 0 && appsOn.length === 0
  const floating = FLOATING.filter((id) => byId[id]).slice(0, SPOTS.length)

  return (
    <div className="nc-home relative flex h-full min-h-0 flex-col overflow-clip">
      {onThreads && (
        <button onClick={onThreads} className={cn(btn.icon, 'absolute left-4 top-3 z-20 hidden rounded-full lg:inline-flex')} aria-label="Show conversations" title="Conversations (Ctrl \\)">
          <PanelLeft />
        </button>
      )}
      {/* the stage: a soft field with the apps floating around it */}
      <div className="nc-stage pointer-events-none absolute inset-0" aria-hidden="true" />
      <DotField className="nc-field pointer-events-none absolute inset-0 size-full text-foreground" />
      <div className="nc-apps absolute inset-0 hidden lg:block" data-named={named || undefined}>
        {floating.map((id, i) => {
          const a = byId[id]
          const live = a.connected || a.status === 'builtin'
          return (
            <button
              key={id}
              onClick={() => openApp(id)}
              className={cn('nc-float group absolute -translate-x-1/2 -translate-y-1/2 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-brand', !live && !named && 'opacity-45 hover:opacity-90')}
              style={{ left: `${SPOTS[i].x}%`, top: `${SPOTS[i].y}%`, animationDelay: `${(i % 4) * -1.6}s` }}
              aria-label={says(id, live)}
            >
              <span className="relative block">
                <AppIcon id={id} className={cn('transition-transform group-hover:scale-110', !live && named && 'opacity-75 group-hover:opacity-100', a.connected && 'ring-2 ring-success/50')} />
                {a.connected && <span className="absolute -right-1 -top-1 size-3 rounded-full border-2 border-background bg-success" />}
              </span>
              <span className="nc-says" style={{ ['--i' as string]: i }} aria-hidden="true">{says(id, live)}</span>
              <span className="nc-tip pointer-events-none absolute left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-xs opacity-0 shadow-float transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                {says(id, live)}
              </span>
            </button>
          )
        })}
      </div>

      <div className={cn('relative z-10 mx-auto flex w-full max-w-[50rem] flex-1 flex-col justify-center px-4 pt-8 sm:px-6', open ? 'nc-open' : recent.length ? 'pb-36' : 'pb-16')}>
        <div className="mb-9 text-center">
          <h1 className="page-title">
            <Rise text={'What would you\nlike to *know?*'} />
          </h1>
        </div>

        {/* what this chat covers */}
        <div className={cn('mb-3 flex min-h-0 flex-wrap items-center justify-center gap-1.5', chosen.length > 3 && 'max-h-[min(8.5rem,24dvh)] overflow-y-auto overscroll-contain pb-5 pt-1 scrollbar-thin [mask-image:linear-gradient(#000_78%,transparent)]')} role="group" aria-label="This chat covers">
          {chosen.length === 0 ? (
            <span className="inline-flex h-8 items-center gap-2 px-2 text-[13.5px] text-muted-foreground">
              <Library className="size-3.5 shrink-0 text-muted-foreground" />
              {!fresh ? (
                <>All your documents {!loading && <span className="tabular-nums text-muted-foreground">{ready.length}</span>}</>
              ) : appsOn.length ? (
                'Nothing of yours added yet. It can still search'
              ) : (
                <span>
                  It answers from what you give it<span className="hidden sm:inline">. {samples ? `So far that’s ${samples === 1 ? 'one sample' : `${samples} samples`}` : 'So far, that’s nothing'}</span>
                </span>
              )}
            </span>
          ) : (
            chosen.map((d) => (
              <span key={d.id} className="inline-flex h-10 max-w-[18rem] items-center gap-2 rounded-full border border-border bg-card pl-2.5 pr-1.5 text-[13.5px] font-medium shadow-soft animate-in fade-in-0 slide-in-from-bottom-4">
                {d.status === 'indexed' ? <FileBadge filename={d.filename} type={d.fileType} size="sm" /> : <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
                <span className="truncate">{d.filename}</span>
                <button onClick={() => onScope(scope.filter((x) => x !== d.id))} className="flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Remove ${d.filename}`}>
                  <X className="size-3" />
                </button>
              </span>
            ))
          )}
          {appsOn.map((id) => (
            <span key={id} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 text-xs font-medium shadow-soft" title="Searched live when your documents don’t cover a question">
              <AppIcon id={id} size="sm" className="size-5 rounded-md border-0 shadow-none [&_svg]:size-3.5" /> {LABEL[id]}
              <span className="size-1.5 rounded-full bg-success" />
            </span>
          ))}
        </div>

        {composer}

        {/* ways to add */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-1">
          <AddButton lead={fresh} icon={<Paperclip className="size-3.5" />} label={fresh ? 'Upload a document' : 'Upload'} onClick={onUpload} />
          {urlOn && <AddButton icon={<Link2 className="size-3.5" />} label="Link" onClick={() => setPicker('link')} />}
          {driveOn && <AddButton icon={<AppIcon id="drive" size="sm" className="size-4 border-0 bg-transparent shadow-none [&_svg]:size-3.5" />} label="Drive" onClick={fromDrive} />}
          {dropboxOn && <AddButton icon={<AppIcon id="dropbox" size="sm" className="size-4 border-0 bg-transparent shadow-none [&_svg]:size-3.5" />} label="Dropbox" onClick={fromDropbox} />}
          {notionOn && <AddButton icon={<AppIcon id="notion" size="sm" className="size-4 border-0 bg-transparent shadow-none [&_svg]:size-3.5" />} label="Notion" onClick={() => setPicker('notion')} />}
          {ready.length > 0 && <AddButton icon={<Library className="size-3.5" />} label="From library" onClick={() => setPicker('library')} />}
          {apps.length > 0 && appsOn.length === 0 && (
            <Link href="/connectors" className={ADD}>
              <span className="flex items-center gap-1" aria-hidden="true">
                {['notion', 'drive', 'github'].map((id) => <AppIcon key={id} id={id} size="sm" className="size-4 rounded-none border-0 bg-transparent !bg-none shadow-none [&_svg]:size-3.5" />)}
              </span>
              Connect your apps
            </Link>
          )}
        </div>

      </div>

      {/* your documents, in hand: take one and this chat is about it */}
      <div className="hand" data-open={open || undefined} role="group" aria-label={open ? 'A place for your document, and samples to try' : 'Your latest documents'}>
          {recent.map((d, i) => (
            <button data-sample={open || undefined} key={d.id} onClick={() => add(d.id)} className="hand-card" style={{ ['--n' as string]: open ? (i ? 1.18 : -1.18) : i - (recent.length - 1) / 2, ['--i' as string]: i }} aria-label={`Ask about ${d.filename}`}>
              <span className="hand-name">{titleOf(d.filename)}</span>
              <Cover doc={d} />
            </button>
          ))}
          <BlankSheet resting={fresh} held={held} sending={sending} doc={first} onPress={first ? onFocus : onUpload} />
      </div>

      <AddDialog picker={picker} onClose={() => setPicker(null)} ready={ready} scope={scope} onScope={onScope} onAdded={added} />
    </div>
  )
}

const ADD = 'inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-[13.5px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'

/** `lead`: the one to start with, while there's nothing here yet. */
function AddButton({ icon, label, onClick, lead }: { icon: React.ReactNode; label: string; onClick: () => void; lead?: boolean }) {
  return (
    <button onClick={onClick} className={cn(ADD, lead && 'border border-border bg-card font-medium text-foreground shadow-soft [&_svg]:text-brand')}>
      {icon} {label}
    </button>
  )
}

/** The pickers: documents already in the library, Notion pages, or a web link. */
function AddDialog({
  picker,
  onClose,
  ready,
  scope,
  onScope,
  onAdded,
}: {
  picker: Picker
  onClose: () => void
  ready: DocumentItem[]
  scope: string[]
  onScope: (ids: string[]) => void
  onAdded: (p: Promise<{ id: string }>, label: string) => Promise<void>
}) {
  const [q, setQ] = useState('')
  const [pages, setPages] = useState<NotionHit[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [url, setUrl] = useState('')

  useEffect(() => {
    setQ('')
    if (picker === 'notion' && pages === null) getNotionPages().then((r) => setPages(r.pages)).catch(() => setPages([]))
  }, [picker, pages])

  const filter = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase())
  const title = picker === 'notion' ? 'Add from Notion' : picker === 'link' ? 'Add a web page or PDF link' : 'Add from your library'

  return (
    <Dialog open={!!picker} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle className="font-display text-[1.6rem]">{title}</DialogTitle>
        <DialogDescription>
          {picker === 'notion' ? 'The page is imported, so answers can cite it.' : picker === 'link' ? 'DocuMind fetches it safely and adds it to this chat.' : 'Choose what this chat should answer from.'}
        </DialogDescription>
        {picker === 'link' ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!url.trim()) return
              setBusy('link')
              await onAdded(importDocumentFromUrl(url.trim()), 'That link')
              setBusy(null)
              setUrl('')
              onClose()
            }}
            className="flex gap-2"
          >
            <input autoFocus type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ink/40 sm:text-sm" />
            <button type="submit" disabled={!url.trim() || busy === 'link'} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-sm font-medium text-ink-foreground disabled:opacity-50">
              {busy === 'link' ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Add
            </button>
          </form>
        ) : (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter" className="h-10 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-base outline-none focus-visible:border-ink/40 sm:text-sm" />
            </div>
            <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-xl border border-border">
              {picker === 'library' &&
                ready.filter((d) => filter(d.filename)).map((d) => {
                  const on = scope.includes(d.id)
                  return (
                    <li key={d.id}>
                      <button onClick={() => onScope(on ? scope.filter((x) => x !== d.id) : [...scope, d.id])} className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-surface">
                        <FileBadge filename={d.filename} type={d.fileType} size="sm" />
                        <span className="min-w-0 flex-1 truncate">{d.filename}</span>
                        <span className={cn('flex size-5 items-center justify-center rounded-md border', on ? 'border-ink bg-ink text-ink-foreground' : 'border-border')}>{on && <Check className="size-3.5" />}</span>
                      </button>
                    </li>
                  )
                })}
              {picker === 'notion' &&
                (pages === null ? (
                  <li className="px-3 py-3 text-sm text-muted-foreground">Loading your pages…</li>
                ) : (
                  pages.filter((p) => filter(p.title || '')).map((p) => (
                    <li key={p.id}>
                      <button
                        disabled={busy === p.id}
                        onClick={async () => {
                          setBusy(p.id)
                          await onAdded(importNotionPage(p.id), p.title || 'That page')
                          setBusy(null)
                          onClose()
                        }}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-surface disabled:opacity-60"
                      >
                        <FileText className="size-4 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate">{!p.title || p.title === 'Untitled' ? 'Untitled page' : p.title}</span>
                        {busy === p.id ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4 text-muted-foreground" />}
                      </button>
                    </li>
                  ))
                ))}
            </ul>
            {picker === 'library' && (
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{scope.length ? `${scope.length} chosen` : 'None chosen: the chat uses all of them'}</span>
                <button onClick={onClose} className="font-medium text-foreground">Done</button>
              </div>
            )}
            {picker === 'notion' && (
              <Link href="/connectors" className="text-xs text-muted-foreground hover:text-foreground">Manage Notion in Connectors</Link>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
