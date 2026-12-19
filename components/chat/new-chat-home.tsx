'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Check, FileText, Library, Link2, Loader2, Paperclip, Plus, Search, X } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { getConnectors, getNotionPages, importDocumentFromDrive, importDocumentFromDropbox, importDocumentFromUrl, importNotionPage, uploadDocument, type ConnectorInfo, type NotionHit } from '@/lib/api'
import type { DocumentItem } from '@/lib/types'
import { useFeature } from '@/lib/features'
import { useWorkspace } from '@/lib/workspace'
import { driveConfigured, pickFromDrive, preloadDrive } from '@/lib/google-drive'
import { dropboxConfigured, dropboxReady, pickFromDropbox, preloadDropbox } from '@/lib/dropbox'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { FileBadge, LogoMark } from '@/components/shared/brand'
import { AppIcon } from '@/components/connectors/app-icon'
import { Rise } from '@/components/shared/rise'
import { DotField } from './dot-field'

/** Where the apps float around the greeting (percent of the stage), left side then right side. */
const SPOTS = [
  { x: 9, y: 20 }, { x: 6, y: 50 }, { x: 10, y: 79 }, { x: 22, y: 91 },
  { x: 91, y: 18 }, { x: 94, y: 49 }, { x: 90, y: 78 }, { x: 78, y: 91 },
]
const FLOATING = ['notion', 'drive', 'dropbox', 'linear', 'atlassian', 'extension', 'web', 'github']
const LABEL: Record<string, string> = {
  notion: 'Notion', drive: 'Google Drive', dropbox: 'Dropbox', linear: 'Linear', atlassian: 'Jira and Confluence',
  extension: 'Browser extension', web: 'Web link', github: 'GitHub', calendar: 'Google Calendar',
}

type Picker = 'library' | 'notion' | 'link' | null

/**
 * The new chat: no document picked in advance. Ask across everything, or add what this chat should focus on:
 * a file, a link, Drive or Dropbox files, Notion pages, or documents already in the library.
 */
export function NewChatHome({
  scope,
  onScope,
  composer,
}: {
  scope: string[]
  onScope: (ids: string[]) => void
  composer: React.ReactNode
}) {
  const { documents, refresh } = useWorkspace()
  const ready = useMemo(() => documents.filter((d) => d.status === 'indexed'), [documents])
  const [apps, setApps] = useState<ConnectorInfo[]>([])
  const [picker, setPicker] = useState<Picker>(null)
  const fileRef = useRef<HTMLInputElement>(null)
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
    window.location.href = '/connectors'
  }

  const chosen = scope.map((id) => documents.find((d) => d.id === id)).filter(Boolean) as DocumentItem[]
  const recent = ready.filter((d) => !scope.includes(d.id)).slice(0, 4)
  const floating = FLOATING.filter((id) => byId[id]).slice(0, SPOTS.length)

  return (
    <div className="nc-home relative flex h-full min-h-0 flex-col overflow-hidden">
      {/* the stage: a soft field with the apps floating around it */}
      <div className="nc-stage pointer-events-none absolute inset-0" aria-hidden="true" />
      <DotField className="nc-field pointer-events-none absolute inset-0 size-full text-foreground" />
      <div className="absolute inset-0 hidden lg:block">
        {floating.map((id, i) => {
          const a = byId[id]
          const live = a.connected || a.status === 'builtin'
          return (
            <button
              key={id}
              onClick={() => openApp(id)}
              className={cn('nc-float group absolute -translate-x-1/2 -translate-y-1/2 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-brand', !live && 'opacity-45 hover:opacity-90')}
              style={{ left: `${SPOTS[i].x}%`, top: `${SPOTS[i].y}%`, animationDelay: `${(i % 4) * -1.6}s` }}
              aria-label={live ? `Add from ${LABEL[id]}` : `Connect ${LABEL[id]}`}
            >
              <span className="relative block">
                <AppIcon id={id} className={cn('transition-transform group-hover:scale-110', a.connected && 'ring-2 ring-success/50')} />
                {a.connected && <span className="absolute -right-1 -top-1 size-3 rounded-full border-2 border-background bg-success" />}
              </span>
              <span className="pointer-events-none absolute left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-xs opacity-0 shadow-float transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                {live ? `Add from ${LABEL[id]}` : `Connect ${LABEL[id]}`}
              </span>
            </button>
          )
        })}
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-8 sm:px-6">
        <div className="mb-6 text-center">
          <span className="nc-mark mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl border border-border bg-card shadow-raised">
            <LogoMark className="size-6" />
          </span>
          <h1 className="font-display text-[clamp(1.6rem,1.1rem+1.6vw,2.3rem)] tracking-tight"><Rise text="What would you like to *know?*" /></h1>
          <p className="mt-2 text-[15px] text-muted-foreground">
            Ask across your documents{appsOn.length ? ' and connected apps' : ''}, or add what this chat should focus on.
          </p>
        </div>

        {/* what this chat covers */}
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5" aria-label="This chat covers">
          {chosen.length === 0 ? (
            <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-medium shadow-soft">
              <Library className="size-3.5 text-muted-foreground" /> All your documents
              <span className="tabular-nums text-muted-foreground">{ready.length}</span>
            </span>
          ) : (
            chosen.map((d) => (
              <span key={d.id} className="inline-flex h-8 max-w-[16rem] items-center gap-1.5 rounded-full border border-ink/25 bg-card pl-1.5 pr-1 text-xs font-medium shadow-soft">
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
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <AddButton icon={<Paperclip className="size-3.5" />} label="Upload" onClick={() => fileRef.current?.click()} />
          {urlOn && <AddButton icon={<Link2 className="size-3.5" />} label="Link" onClick={() => setPicker('link')} />}
          {driveOn && <AddButton icon={<AppIcon id="drive" size="sm" className="size-4 border-0 bg-transparent shadow-none [&_svg]:size-3.5" />} label="Drive" onClick={fromDrive} />}
          {dropboxOn && <AddButton icon={<AppIcon id="dropbox" size="sm" className="size-4 border-0 bg-transparent shadow-none [&_svg]:size-3.5" />} label="Dropbox" onClick={fromDropbox} />}
          {notionOn && <AddButton icon={<AppIcon id="notion" size="sm" className="size-4 border-0 bg-transparent shadow-none [&_svg]:size-3.5" />} label="Notion" onClick={() => setPicker('notion')} />}
          {ready.length > 0 && <AddButton icon={<Library className="size-3.5" />} label="From library" onClick={() => setPicker('library')} />}
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff"
            multiple
            hidden
            onChange={(e) => {
              for (const f of Array.from(e.currentTarget.files || [])) void added(uploadDocument(f), f.name)
              e.currentTarget.value = ''
            }}
          />
        </div>

        {recent.length > 0 && (
          <div className="mt-6">
            <p className="mb-2 text-xs font-medium text-muted-foreground">Recent documents</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {recent.map((d) => (
                <button key={d.id} onClick={() => add(d.id)} className="group flex items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-2 text-left text-sm shadow-soft transition-colors hover:border-ink/25 hover:bg-card">
                  <FileBadge filename={d.filename} type={d.fileType} size="sm" />
                  <span className="min-w-0 flex-1 truncate">{d.filename}</span>
                  <Plus className="size-3.5 text-muted-foreground transition-transform group-hover:rotate-90 group-hover:text-foreground" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <AddDialog picker={picker} onClose={() => setPicker(null)} ready={ready} scope={scope} onScope={onScope} onAdded={added} />
    </div>
  )
}

function AddButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-medium text-muted-foreground shadow-soft transition-colors hover:border-ink/25 hover:text-foreground">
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
        <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
        <DialogDescription className="text-xs">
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
