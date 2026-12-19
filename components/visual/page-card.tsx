'use client'

/**
 * Visuals 2: a generated page in the chat. The card follows the background job (progress, then the result);
 * "Open" shows the page in a side panel.
 *
 * The page is untrusted generated code, so it never runs in this app's origin: the frame loads it from the API
 * through a signed, short-lived link, and the API serves it with a Content-Security-Policy `sandbox` (an opaque
 * origin, no network, no forms, no popups, no top navigation). The frame here adds `sandbox="allow-scripts
 * allow-modals"` too. The only messages accepted from it, and only from that frame, are a citation click (which
 * shows the passage below the page) and its size.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, BookOpen, Download, ExternalLink, FileText, LayoutTemplate, Loader2, Printer, ScanText, ShieldCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { getArtifactById, getPageViewUrl, getSharedArtifact, getSharedPageViewUrl } from '@/lib/api'
import type { Artifact, ImageVisual, PagePayload, PageVisual } from '@/lib/types'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { toSource } from '@/lib/api'
import { useWorkspace } from '@/lib/workspace'
import { SAVE_NAME, SaveAnswerDialog, useSaveTargets } from '@/components/connectors/save-to-notion'
import { BookmarkPlus } from 'lucide-react'
import { useOpenSource } from '@/components/chat/source-viewer'

const STYLE_LABEL: Record<PageVisual['style'], string> = {
  explainer: 'Explainer',
  report: 'Report',
  infographic: 'Infographic',
  study: 'Study sheet',
  walkthrough: 'Walkthrough',
}

function usePageArtifact<P = PagePayload>(id: string, share?: string) {
  const [art, setArt] = useState<Artifact<P> | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout>
    const poll = async () => {
      try {
        const a = share ? await getSharedArtifact<P>(share, id) : await getArtifactById<P>(id)
        if (!live) return
        setArt(a)
        if (a.status === 'queued' || a.status === 'running') timer = setTimeout(poll, 1500)
      } catch (e) {
        if (live) setError((e as Error).message)
      }
    }
    poll()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [id, share])
  return { art, error }
}

/** `share`: shown in a shared conversation (read-only): fetched through that share link, no follow-up hints. */
export function PageCard({ v, share }: { v: PageVisual; share?: string }) {
  const { art, error } = usePageArtifact(v.artifact_id, share)
  const [open, setOpen] = useState(false)
  const page = art?.status === 'ready' ? art.payload : null
  const label = STYLE_LABEL[v.style] ?? 'Page'

  const download = async () => {
    if (!page) return
    // a shared page's payload leaves the HTML out: fetch it through its signed link instead
    const html: string = page.html ?? (await fetch(share ? await getSharedPageViewUrl(share, v.artifact_id) : await getPageViewUrl(v.artifact_id)).then((r) => r.text()))
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${page.title.replace(/[^\w-]+/g, '-').toLowerCase() || 'page'}.html`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-start gap-3 p-3.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
          <LayoutTemplate className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{page?.title ?? (v.base ? `Changing the ${label.toLowerCase()}` : `Making your ${label.toLowerCase()}`)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            <span className="label-mono">{label}</span>
            {page && <> · version {page.version}</>}
            {v.change && <> · “{v.change}”</>}
          </p>
          {art && (art.status === 'queued' || art.status === 'running') && (
            <div className="mt-2.5">
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${Math.max(6, art.progress?.pct ?? 6)}%` }} />
              </div>
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3 animate-spin" />
                {art.queue_position ? `Waiting to start (${art.queue_position} ahead)` : (art.progress?.message ?? 'Starting')}
              </p>
            </div>
          )}
          {(art?.status === 'failed' || error) && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-destructive">
              <AlertCircle className="mt-px size-3.5 shrink-0" /> {art?.error || error}
            </p>
          )}
          {page && (
            <p className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground" title="Each fact on the page was checked against the passage it cites">
              <ShieldCheck className="size-3.5 text-success" />
              {page.stats.kept} facts checked against the document
              {page.stats.dropped_unsupported + page.stats.dropped_uncited > 0 &&
                ` · ${page.stats.dropped_unsupported + page.stats.dropped_uncited} left out`}
            </p>
          )}
        </div>
      </div>
      {page && (
        <div className="flex flex-wrap items-center gap-1 border-t border-border bg-surface/60 px-2.5 py-2 text-xs">
          <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-md bg-ink px-2.5 py-1.5 font-medium text-ink-foreground hover:opacity-90">
            <BookOpen className="size-3.5" /> Open
          </button>
          <button onClick={download} className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
            <Download className="size-3.5" /> HTML
          </button>
          {!share && <SavePage page={page} docId={art?.doc_id} />}
          {!share && <span className="ml-auto pr-1 text-muted-foreground">Ask to change it: “make it shorter”, “add a section on …”</span>}
        </div>
      )}
      {page && <PagePanel id={v.artifact_id} docId={art?.doc_id} share={share} page={page} open={open} onOpenChange={setOpen} onDownload={download} />}
    </div>
  )
}

/**
 * A checked page as plain Markdown for Notion, Linear, Jira or GitHub: its headings and every checked fact with its
 * citation. DOMParser builds an inert document (its scripts never run); DocuMind's badges and the picture are left out.
 */
export function pageMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script, style, .dm-cite, [data-dm-illustration]').forEach((e) => e.remove())
  const out: string[] = []
  doc.body.querySelectorAll('h1, h2, h3, h4, [data-cite]').forEach((el) => {
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
    if (!text) return
    if (/^H[1-4]$/.test(el.tagName)) {
      if (!el.querySelector('[data-cite]')) out.push('', `${'#'.repeat(Math.min(Number(el.tagName[1]), 3))} ${text}`, '')
      return
    }
    const cites = (el.getAttribute('data-cite') ?? '').split(/\s+/).filter(Boolean).map((n) => `[${n}]`).join('')
    out.push(`${el.closest('li') ? '- ' : ''}${text} ${cites}`.trim())
  })
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** Save a generated page to a connected app, through the same preview-and-approve dialog as answers. */
function SavePage({ page, docId }: { page: PagePayload; docId?: string }) {
  const targets = useSaveTargets()
  const { documents } = useWorkspace()
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState<import('@/lib/types').ChatMessage | null>(null)
  if (!targets.length || !page.html) return null
  const filename = documents.find((d) => d.id === docId)?.filename ?? 'the document'
  return (
    <>
      <button
        onClick={() => {
          setMessage({
            id: 'page',
            role: 'assistant',
            content: pageMarkdown(page.html!),
            timestamp: new Date(),
            sources: page.passages.map((p) => toSource({ chunk_id: p.chunk_id, page: p.page, text: p.text }, filename)),
          })
          setOpen(true)
        }}
        className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        title={`Save to ${targets.map((t) => SAVE_NAME[t]).join(', ')}`}
      >
        <BookmarkPlus className="size-3.5" /> Save
      </button>
      {message && <SaveAnswerDialog message={message} targets={targets} open={open} onOpenChange={setOpen} title={page.title} />}
    </>
  )
}

/** An AI illustration asked for in chat: the picture with its label, never presented as from the document. */
export function ImageCard({ v, share }: { v: ImageVisual; share?: string }) {
  const { art, error } = usePageArtifact<{ image: string; label: string; subject: string }>(v.artifact_id, share)
  const img = art?.status === 'ready' ? art.payload : null
  return (
    <figure className="mt-3 overflow-hidden rounded-xl border border-border bg-card">
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element -- a generated data: URI, not a remote image
        <img src={img.image} alt={img.label} className="block aspect-video w-full object-cover" />
      ) : art?.status === 'failed' || error ? (
        <p className="flex items-start gap-1.5 p-4 text-sm text-muted-foreground">
          <AlertCircle className="mt-0.5 size-4 shrink-0" /> {art?.error || error}
        </p>
      ) : (
        <div className="flex aspect-video w-full items-center justify-center bg-surface text-sm text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin" /> {art?.progress?.message ?? 'Drawing'}
        </div>
      )}
      <figcaption className="flex items-center gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground">
        <span className="rounded-full border border-border px-2 py-0.5 font-medium text-foreground">AI illustration</span>
        not from the document · decoration only
        {img && (
          <a href={img.image} download="illustration.webp" className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-muted hover:text-foreground">
            <Download className="size-3.5" /> Save
          </a>
        )}
      </figcaption>
    </figure>
  )
}

function PagePanel({
  id,
  docId,
  share,
  page,
  open,
  onOpenChange,
  onDownload,
}: {
  id: string
  /** the document it was made from */
  docId?: string
  share?: string
  page: PagePayload
  open: boolean
  onOpenChange: (o: boolean) => void
  onDownload: () => void
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [src, setSrc] = useState<string | null>(null)
  const [cites, setCites] = useState(true)
  const [passage, setPassage] = useState<number | null>(null)
  const { resolved } = useTheme()
  const viewer = useOpenSource()

  useEffect(() => {
    if (!open) return
    let live = true
    setSrc(null)
    ;(share ? getSharedPageViewUrl(share, id) : getPageViewUrl(id))
      .then((u) => live && setSrc(u))
      .catch((e) => toast.error('Couldn’t open the page', { description: (e as Error).message }))
    return () => {
      live = false
    }
  }, [open, id, share])

  const post = useCallback((msg: object) => frame.current?.contentWindow?.postMessage(msg, '*'), [])
  useEffect(() => post({ type: 'documind:theme', theme: resolved }), [resolved, post, src])
  useEffect(() => post({ type: 'documind:cites', show: cites }), [cites, post, src])

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return // only our page's own frame
      const d = e.data as { type?: string; n?: unknown }
      if (d?.type === 'documind:cite' && typeof d.n === 'number' && d.n >= 1 && d.n <= page.passages.length) setPassage(d.n)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [page.passages.length])

  const p = passage ? page.passages[passage - 1] : null
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[min(980px,96vw)]" showCloseButton={false}>
        <SheetTitle className="sr-only">{page.title}</SheetTitle>
        <header className="flex items-center gap-2 border-b border-border px-4 py-2.5">
          <FileText className="size-4 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{page.title}</p>
            <p className="text-xs text-muted-foreground">
              {STYLE_LABEL[page.style]} · version {page.version} · {page.stats.kept} facts checked · click any fact to see its passage
            </p>
          </div>
          <label className="mr-1 inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
            <input type="checkbox" checked={cites} onChange={(e) => setCites(e.target.checked)} className="accent-[var(--brand)]" />
            Citations
          </label>
          <button onClick={() => post({ type: 'documind:print' })} className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" title="Print or save as PDF">
            <Printer className="size-4" />
          </button>
          <button onClick={onDownload} className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" title="Download the page (HTML)">
            <Download className="size-4" />
          </button>
          {src && (
            <a href={src} target="_blank" rel="noopener noreferrer" className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" title="Open in a new tab (still sandboxed)">
              <ExternalLink className="size-4" />
            </a>
          )}
          <button onClick={() => onOpenChange(false)} className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Close">
            <X className="size-4" />
          </button>
        </header>
        <div className="relative min-h-0 flex-1 bg-surface-2/60">
          {!src && <div className="absolute inset-4 animate-pulse rounded-lg bg-muted" />}
          {src && (
            <iframe
              ref={frame}
              src={src}
              title={page.title}
              sandbox="allow-scripts allow-modals"
              referrerPolicy="no-referrer"
              onLoad={() => {
                post({ type: 'documind:theme', theme: resolved })
                post({ type: 'documind:cites', show: cites })
              }}
              className="size-full border-0"
            />
          )}
        </div>
        {p && (
          <footer className="flex items-start gap-3 border-t border-border bg-card px-4 py-3 text-sm">
            <span className="mt-0.5 flex h-5 min-w-5 items-center justify-center rounded-[4px] bg-highlight px-1 font-mono text-[11px] font-semibold">{passage}</span>
            <div className="min-w-0 flex-1">
              <p className="label-mono mb-1">Page {p.page}</p>
              <p className="line-clamp-3 border-l-2 border-evidence pl-2 text-[13px] leading-relaxed text-muted-foreground">{p.text}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              {viewer?.canOpen(docId) && (
                <button
                  onClick={() => {
                    onOpenChange(false)
                    viewer.open({ docId, page: p.page, chunkId: p.chunk_id })
                  }}
                  className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground')}
                >
                  <ScanText className="size-3.5" /> View on page
                </button>
              )}
              <button onClick={() => setPassage(null)} className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close passage">
                <X className="size-3.5" />
              </button>
            </div>
          </footer>
        )}
      </SheetContent>
    </Sheet>
  )
}
