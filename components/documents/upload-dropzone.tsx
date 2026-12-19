'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { ArrowRight, ArrowUp, CheckCircle2, Link2, Loader2, X, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { importDocumentFromDrive, importDocumentFromDropbox, importDocumentFromUrl, uploadDocument } from '@/lib/api'
import { driveConfigured, forgetDriveToken, pickFromDrive, preloadDrive } from '@/lib/google-drive'
import { dropboxConfigured, dropboxReady, pickFromDropbox, preloadDropbox } from '@/lib/dropbox'
import { DropboxIcon } from '@/components/shared/dropbox-icon'
import { GoogleDriveIcon } from '@/components/shared/google-drive-icon'
import { useFeature } from '@/lib/features'
import { formatBytes, fileExt, plural } from '@/lib/format'
import { useWorkspace } from '@/lib/workspace'
import { FileBadge } from '@/components/shared/brand'

// images become searchable one-page PDFs on the server (OCR + an AI description of the picture)
const ALLOWED = ['pdf', 'docx', 'txt', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'tif', 'tiff']
const MAX_BYTES = 25 * 1024 * 1024

type Phase = 'fetching' | 'uploading' | 'indexing' | 'ready' | 'failed'

interface QueueItem {
  key: string
  name: string
  size: number
  phase: Phase
  progress: number
  docId?: string
  error?: string
  /** D5: imported from a link (named by its host until the server names the document) */
  link?: boolean
  /** D6: picked in Google Drive */
  drive?: boolean
}

export function UploadDropzone({
  compact = false,
  autoOpen = false,
  wholePage = false,
  onActivity,
  className,
}: {
  compact?: boolean
  autoOpen?: boolean
  /** files can be dropped anywhere on the page, not only on the tray */
  wholePage?: boolean
  /** something is on its way in: keep the list of uploads in sight */
  onActivity?: () => void
  className?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [queue, setQueue] = useState<QueueItem[]>([])
  const { documents, refresh } = useWorkspace()

  useEffect(() => {
    if (autoOpen) inputRef.current?.click()
  }, [autoOpen])

  // Indexing status comes from the workspace (it polls while anything is processing).
  const notified = useRef(new Set<string>())
  useEffect(() => {
    queue.forEach((item) => {
      if (item.phase !== 'indexing' || !item.docId || notified.current.has(item.docId)) return
      const doc = documents.find((d) => d.id === item.docId)
      if (doc?.status === 'indexed') {
        notified.current.add(doc.id)
        toast.success(`${item.name} is ready`, {
          description: `${plural(doc.pages, 'page')} · ${plural(doc.chunks, 'chunk')} indexed`,
          action: { label: 'Ask', onClick: () => (window.location.href = `/chat?docId=${doc.id}`) },
        })
      }
    })
    setQueue((q) => {
      let changed = false
      const next = q.map((item) => {
        if (item.phase !== 'indexing' || !item.docId) return item
        const doc = documents.find((d) => d.id === item.docId)
        if (doc?.status === 'indexed') {
          changed = true
          return { ...item, phase: 'ready' as Phase }
        }
        if (doc && (doc.status === 'failed' || doc.status === 'error')) {
          changed = true
          return { ...item, phase: 'failed' as Phase, error: doc.error || 'Could not extract text from this file' }
        }
        return item
      })
      return changed ? next : q
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documents])

  const update = (key: string, patch: Partial<QueueItem>) =>
    setQueue((q) => q.map((i) => (i.key === key ? { ...i, ...patch } : i)))

  const activity = useRef(onActivity)
  useEffect(() => {
    activity.current = onActivity
  })
  const start = useCallback(
    async (files: File[]) => {
      if (files.length) activity.current?.()
      for (const file of files) {
        const ext = fileExt(file.name)
        if (!ALLOWED.includes(ext)) {
          toast.error(`${file.name}: unsupported type`, { description: 'Upload a PDF, DOCX, TXT or an image (JPG, PNG, WebP…).' })
          continue
        }
        if (file.size > MAX_BYTES) {
          toast.error(`${file.name} is too large`, { description: `The limit is ${formatBytes(MAX_BYTES)} per file.` })
          continue
        }
        const key = `${file.name}-${file.size}-${Date.now()}-${Math.random()}`
        setQueue((q) => [{ key, name: file.name, size: file.size, phase: 'uploading', progress: 0 }, ...q])
        try {
          const res = await uploadDocument(file, (p) => update(key, { progress: p }))
          update(key, { phase: 'indexing', progress: 1, docId: res.id })
          refresh()
        } catch (e) {
          update(key, { phase: 'failed', error: e instanceof Error ? e.message : 'Upload failed' })
        }
      }
    },
    [refresh],
  )

  // Anywhere on the page: the whole window becomes the tray while a file is over it.
  const [over, setOver] = useState(false)
  useEffect(() => {
    if (!wholePage) return
    let depth = 0
    const files = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    const enter = (e: DragEvent) => {
      if (!files(e)) return
      depth++
      setOver(true)
    }
    const leave = (e: DragEvent) => {
      if (files(e) && --depth <= 0) setOver(false)
    }
    const move = (e: DragEvent) => files(e) && e.preventDefault()
    const drop = (e: DragEvent) => {
      depth = 0
      setOver(false)
      if (!files(e) || e.defaultPrevented) return // already dropped on the tray itself
      e.preventDefault()
      start(Array.from(e.dataTransfer!.files))
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', move)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', move)
      window.removeEventListener('drop', drop)
    }
  }, [wholePage, start])

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    start(Array.from(e.dataTransfer.files))
  }

  const dismiss = (key: string) => setQueue((q) => q.filter((i) => i.key !== key))

  // D5: a web page or PDF link joins the same list as uploads (same progress, queue position and errors).
  const importOn = useFeature('url_import')
  const [link, setLink] = useState('')
  const importLink = async (e: React.FormEvent) => {
    e.preventDefault()
    const url = link.trim()
    if (!url) return
    let host = url
    try {
      host = new URL(url).hostname
    } catch {
      toast.error('Paste a full web address', { description: 'It should start with https://' })
      return
    }
    activity.current?.()
    const key = `link-${Date.now()}-${Math.random()}`
    setQueue((q) => [{ key, name: host, size: 0, phase: 'fetching', progress: 0, link: true }, ...q])
    setLink('')
    try {
      const res = await importDocumentFromUrl(url)
      update(key, { phase: 'indexing', docId: res.id, name: res.filename })
      refresh()
    } catch (err) {
      update(key, { phase: 'failed', error: err instanceof Error ? err.message : 'Import failed' })
    }
  }

  // D6: files picked in Google Drive join the same list too; the server downloads each one.
  const driveOn = useFeature('drive_import') && driveConfigured
  const [picking, setPicking] = useState(false)
  useEffect(() => {
    if (driveOn) preloadDrive().catch(() => {})
  }, [driveOn])
  const importDrive = async () => {
    setPicking(true)
    let picked: Awaited<ReturnType<typeof pickFromDrive>>
    try {
      picked = await pickFromDrive()
    } catch (err) {
      toast.error('Google Drive didn’t open', { description: err instanceof Error ? err.message : undefined })
      return
    } finally {
      setPicking(false)
    }
    if (!picked) return
    activity.current?.()
    const items = picked.files.map((f) => ({ ...f, key: `drive-${f.id}-${Date.now()}-${Math.random()}` }))
    setQueue((q) => [...items.map((f) => ({ key: f.key, name: f.name, size: 0, phase: 'fetching' as Phase, progress: 0, drive: true })), ...q])
    await Promise.all(
      items.map(async (f) => {
        try {
          const res = await importDocumentFromDrive(f.id, picked.token)
          update(f.key, { phase: 'indexing', docId: res.id, name: res.filename })
          refresh()
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Import failed'
          if (/allow access|Pick it again/i.test(message)) forgetDriveToken()
          update(f.key, { phase: 'failed', error: message })
        }
      }),
    )
  }

  // Files picked in the Dropbox Chooser join the same list; the server downloads each temporary link once.
  const dropboxOn = useFeature('dropbox_import') && dropboxConfigured
  useEffect(() => {
    if (dropboxOn) preloadDropbox().catch(() => {})
  }, [dropboxOn])
  const importDropbox = async () => {
    if (!dropboxReady()) {
      preloadDropbox().catch(() => {})
      toast.message('Dropbox is still loading', { description: 'Try again in a moment.' })
      return
    }
    let picked: Awaited<ReturnType<typeof pickFromDropbox>>
    try {
      picked = await pickFromDropbox()   // opened straight from the click, so the popup isn't blocked
    } catch (err) {
      toast.error('Dropbox didn’t open', { description: err instanceof Error ? err.message : undefined })
      return
    }
    if (!picked) return
    activity.current?.()
    const items = picked.map((f) => ({ ...f, key: `dropbox-${Date.now()}-${Math.random()}` }))
    setQueue((q) => [...items.map((f) => ({ key: f.key, name: f.name, size: f.bytes, phase: 'fetching' as Phase, progress: 0 })), ...q])
    await Promise.all(
      items.map(async (f) => {
        try {
          const res = await importDocumentFromDropbox(f.link, f.name)
          update(f.key, { phase: 'indexing', docId: res.id, name: res.filename })
          refresh()
        } catch (err) {
          update(f.key, { phase: 'failed', error: err instanceof Error ? err.message : 'Import failed' })
        }
      }),
    )
  }

  return (
    <div className={cn('space-y-3', className)}>
      {over &&
        createPortal(
          <div className="drop-veil pointer-events-none fixed inset-0 z-[60] flex flex-col items-center justify-center gap-10 bg-background/85 backdrop-blur-md">
            <div className="absolute inset-4 rounded-3xl border-2 border-dashed border-brand/60" />
            <div className="drop-sheet flex h-64 w-48 flex-col gap-3 rounded-md bg-[var(--paper)] p-6 text-[var(--paper-ink)] shadow-float">
              {[100, 92, 70, 96, 84, 60].map((w, i) => (
                <span key={i} className={cn('h-2 rounded-full', i === 2 ? 'bg-[var(--paper-mark)]' : 'bg-current opacity-15')} style={{ width: `${w}%` }} />
              ))}
            </div>
            <p className="font-display text-[clamp(2rem,1rem+3vw,3.6rem)]">
              Let <span className="accent-word">go</span>
            </p>
          </div>,
          document.body,
        )}
      <div className={cn(!compact && 'grid items-stretch gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]')}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        aria-label="Upload documents"
        className={cn(
          'group relative flex cursor-pointer items-center overflow-hidden border-dashed transition-[border-color,background-color] duration-300',
          compact ? 'gap-4 rounded-xl border px-4 py-4' : 'min-h-56 gap-10 rounded-3xl border-[1.5px] px-[clamp(1.5rem,4vw,3.5rem)] py-9',
          dragging ? 'border-brand bg-brand-soft' : compact ? 'border-input bg-card hover:border-ink/35 hover:bg-surface' : 'border-foreground/25 bg-surface/60 hover:border-brand/70 hover:bg-surface',
        )}
      >
        {/* A page that "receives" the file: lines lift and one gets highlighted on hover/drag. */}
        <div
          className={cn(
            'relative shrink-0 rounded-md transition-transform duration-500 ease-[var(--ease-out-expo)]',
            compact ? 'h-12 w-10 border border-border bg-card p-2 shadow-raised' : 'hidden h-36 w-28 -rotate-6 bg-[var(--paper)] p-4 shadow-float sm:block [&>span:not(:last-child)]:!mt-2.5 [&>span:not(:last-child)]:!h-1.5 [&>span:not(:last-child)]:!bg-[oklch(0.22_0.01_70/16%)] [&>span:nth-child(2)]:!w-full [&>span:nth-child(2)]:!bg-[var(--paper-mark)]',
            dragging ? '-translate-y-1 rotate-[-4deg]' : 'group-hover:-translate-y-1.5 group-hover:rotate-[2deg]',
          )}
          aria-hidden="true"
        >
          <span className="block h-[3px] w-full rounded-full bg-border" />
          <span
            className={cn(
              'mt-[5px] block h-[3px] rounded-full transition-all duration-300',
              dragging ? 'w-full bg-highlight' : 'w-4/5 bg-border group-hover:w-full group-hover:bg-highlight',
            )}
          />
          <span className="mt-[5px] block h-[3px] w-11/12 rounded-full bg-border" />
          {!compact && <span className="mt-[5px] block h-[3px] w-3/5 rounded-full bg-border" />}
          <span className={cn('absolute flex items-center justify-center rounded-full bg-brand text-brand-foreground shadow-soft', compact ? '-bottom-1.5 -right-1.5 size-5' : '-bottom-3 -right-3 size-10')}>
            <ArrowUp className={compact ? 'size-3' : 'size-5'} />
          </span>
        </div>
        <div className={cn('relative min-w-0 text-left', compact ? 'space-y-1' : 'space-y-2.5')}>
          <p className={cn('text-foreground', compact ? 'text-sm font-medium' : 'font-display text-[clamp(1.5rem,1.1rem+1.4vw,2.2rem)]')}>
            {dragging ? 'Release to upload' : (
              <>
                Drop files or <span className="underline decoration-border underline-offset-4 group-hover:decoration-foreground">browse</span>
              </>
            )}
          </p>
          <p className={cn('text-muted-foreground', compact ? 'text-xs' : 'max-w-md text-[14px] leading-relaxed')}>
            PDF, Word, text or pictures (photos, screenshots, receipts), up to {formatBytes(MAX_BYTES)} each, several at once. Uploads are deleted after 7 days.
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff"
          onChange={(e) => {
            start(Array.from(e.currentTarget.files || []))
            e.currentTarget.value = ''
          }}
        />
      </div>

      {(importOn || driveOn || dropboxOn) && (
        <div className={cn(compact ? 'mt-3 space-y-2' : 'flex flex-col justify-center gap-2.5 rounded-3xl border border-border bg-card p-5 sm:p-6')}>
      {!compact && <p className="pb-1 text-[15px] font-medium">Or bring it from somewhere else</p>}
      {importOn && (
        <form onSubmit={importLink} className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="url"
              inputMode="url"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder={compact ? 'Or paste a link to a web page or PDF' : 'Paste a link to a web page or PDF'}
              aria-label="Import from a link"
              className="h-11 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ink/40"
            />
          </div>
          <button
            type="submit"
            disabled={!link.trim()}
            className="h-11 shrink-0 rounded-xl border border-border px-3.5 text-sm font-medium hover:bg-muted disabled:opacity-50"
          >
            Import
          </button>
        </form>
      )}
      {(driveOn || dropboxOn) && (
        <div className={cn('grid gap-2', driveOn && dropboxOn && 'sm:grid-cols-2')}>
          {driveOn && (
            <button
              type="button"
              onClick={importDrive}
              disabled={picking}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-background px-3.5 text-sm font-medium hover:bg-muted disabled:opacity-60"
            >
              {picking ? <Loader2 className="size-4 animate-spin" /> : <GoogleDriveIcon className="size-4" />}
              {dropboxOn ? 'Google Drive' : 'Import from Google Drive'}
            </button>
          )}
          {dropboxOn && (
            <button
              type="button"
              onClick={importDropbox}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-background px-3.5 text-sm font-medium hover:bg-muted"
            >
              <DropboxIcon className="size-4" />
              {driveOn ? 'Dropbox' : 'Import from Dropbox'}
            </button>
          )}
        </div>
      )}
        </div>
      )}
      </div>

      {queue.length > 0 && (
        <ul className="space-y-2" aria-live="polite">
          {queue.map((item) => (
            <li
              key={item.key}
              className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 shadow-soft animate-in fade-in-0 slide-in-from-top-1"
            >
              <FileBadge filename={item.name} type={item.link && item.phase !== 'indexing' && item.phase !== 'ready' ? 'url' : undefined} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium">{item.name}</p>
                  {item.size > 0 && <span className="shrink-0 text-xs text-muted-foreground">{formatBytes(item.size)}</span>}
                </div>
                {item.phase === 'fetching' && (
                  <p className="mt-0.5 text-xs">
                    <span className="pulse-text text-muted-foreground">Fetching the page…</span>
                  </p>
                )}
                {item.phase === 'uploading' && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-ink transition-[width] duration-200"
                        style={{ width: `${Math.round(item.progress * 100)}%` }}
                      />
                    </div>
                    <span className="w-9 text-right text-[11px] tabular-nums text-muted-foreground">
                      {Math.round(item.progress * 100)}%
                    </span>
                  </div>
                )}
                {item.phase === 'indexing' && (
                  <p className="mt-0.5 text-xs">
                    <span className="pulse-text text-muted-foreground">
                      {documents.find((d) => d.id === item.docId)?.progress ?? 'Extracting, chunking, embedding, indexing…'}
                    </span>
                  </p>
                )}
                {item.phase === 'ready' && <p className="mt-0.5 text-xs text-success">Indexed and ready to ask</p>}
                {item.phase === 'failed' && <p className="mt-0.5 text-xs text-destructive">{item.error}</p>}
              </div>
              {item.phase === 'fetching' || item.phase === 'uploading' || item.phase === 'indexing' ? (
                <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
              ) : item.phase === 'ready' ? (
                <Link
                  href={`/chat?docId=${item.docId}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-ink px-2.5 py-1 text-xs font-medium text-ink-foreground transition hover:bg-ink/85"
                >
                  Ask <ArrowRight className="size-3" />
                </Link>
              ) : (
                <XCircle className="size-4 shrink-0 text-destructive" />
              )}
              {(item.phase === 'ready' || item.phase === 'failed') && (
                <button
                  onClick={() => dismiss(item.key)}
                  className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label={`Dismiss ${item.name}`}
                >
                  {item.phase === 'ready' ? <CheckCircle2 className="size-4 text-success" /> : <X className="size-4" />}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
