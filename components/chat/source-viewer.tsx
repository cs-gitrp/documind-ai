'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ExternalLink, FileText, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getChunk, getDownloadUrl, getPageText } from '@/lib/api'
import { matchPassage, type MatchQuality } from '@/lib/pdf-match'
import { useFeature } from '@/lib/features'
import { useWorkspace } from '@/lib/workspace'
import type { DocumentItem } from '@/lib/types'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'

/** What to show: a page, optionally with one passage (chunk) highlighted. */
export interface SourceTarget {
  page: number
  chunkId?: number
  /** The exact sentences the answer relies on (inside the passage): marked more strongly than the rest. */
  quotes?: string[]
  /** Which document (default: the one this chat is about). A chat across documents always says. */
  docId?: string | null
  /** The passage's words, for a source saved without its passage number. */
  text?: string
}

const ViewerContext = createContext<{ open: (t: SourceTarget) => void; docId?: string; canOpen: (docId?: string | null) => boolean } | null>(null)

/** Open the original document at a page/passage from anywhere inside the chat (citations, brief, evidence). */
export const useOpenSource = () => useContext(ViewerContext)

export function SourceViewerProvider({ doc, extra, children }: {
  doc?: DocumentItem
  /** documents outside this person's library that they may read (a teammate's, in a shared collection) */
  extra?: DocumentItem[]
  children: React.ReactNode
}) {
  const { documents } = useWorkspace()
  const [target, setTarget] = useState<SourceTarget | null>(null)
  const open = useCallback((t: SourceTarget) => setTarget(t), [])
  const find = useCallback(
    (id?: string | null) => (!id || id === doc?.id ? doc : documents.find((d) => d.id === id) ?? extra?.find((d) => d.id === id)),
    [doc, documents, extra],
  )
  const canOpen = useCallback((id?: string | null) => !!find(id), [find])
  const value = useMemo(() => ({ open, docId: doc?.id, canOpen }), [open, doc?.id, canOpen])
  const shown = target ? find(target.docId) : undefined
  // Older backends have no passage/page endpoints: without the flag, links fall back to opening the file.
  const enabled = useFeature('viewer')
  return (
    <ViewerContext.Provider value={enabled ? value : null}>
      {children}
      <Sheet open={!!shown} onOpenChange={(o) => !o && setTarget(null)}>
        <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[min(820px,92vw)]" showCloseButton={false}>
          <SheetTitle className="sr-only">Original document</SheetTitle>
          {target && shown && <SourceViewer key={shown.id} doc={shown} target={target} onClose={() => setTarget(null)} />}
        </SheetContent>
      </Sheet>
    </ViewerContext.Provider>
  )
}

/** The original document in a side sheet, outside a chat (2.3: a collection's documents, including teammates'). */
export function DocumentViewerSheet({ doc, target, onClose }: { doc: DocumentItem | null; target: SourceTarget; onClose: () => void }) {
  return (
    <Sheet open={!!doc} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[min(820px,92vw)]" showCloseButton={false}>
        <SheetTitle className="sr-only">Original document</SheetTitle>
        {doc && <SourceViewer doc={doc} target={target} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  )
}

// pdf.js is ~1 MB: load it only when a source is opened, and keep open documents for the session.
type PdfJs = typeof import('pdfjs-dist')
let pdfjsPromise: Promise<PdfJs> | null = null
function loadPdfJs(): Promise<PdfJs> {
  pdfjsPromise ??= import('pdfjs-dist').then((m) => {
    m.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs'
    return m
  })
  return pdfjsPromise
}
const pdfCache = new Map<string, Promise<import('pdfjs-dist').PDFDocumentProxy>>()

const QUALITY_NOTE: Record<MatchQuality, string> = {
  exact: 'The highlighted text is the exact cited passage.',
  anchors: 'Highlighted from the passage’s first and last lines (the PDF splits the text slightly differently).',
  partial: 'Part of the passage is on this page; it may continue on the next one.',
  none: 'Couldn’t pinpoint the passage on this page; it’s from this page of the document.',
}

function SourceViewer({ doc, target, onClose }: { doc: DocumentItem; target: SourceTarget; onClose: () => void }) {
  const [page, setPage] = useState(target.page)
  const [passage, setPassage] = useState<{ text: string; page: number; span: [number, number] | null } | null>(null)
  const [quality, setQuality] = useState<MatchQuality | null>(null)
  const [focused, setFocused] = useState(false)
  const onQuality = useCallback((q: MatchQuality | null, f = false) => {
    setQuality(q)
    setFocused(f)
  }, [])
  const [pages, setPages] = useState(doc.pages || 1)
  const [error, setError] = useState<string | null>(null)
  const isPdf = doc.fileType === 'pdf'

  useEffect(() => {
    setPage(target.page)
    setPassage(null)
    setQuality(null)
    if (target.chunkId === undefined) {
      if (target.text) setPassage({ text: target.text, page: target.page, span: null })
      return
    }
    getChunk(doc.id, target.chunkId)
      .then((c) => {
        setPassage({ text: c.text, page: c.page, span: c.span })
        setPage(c.page)
      })
      .catch(() => setPassage(null))
  }, [doc.id, target])

  const onPassagePage = passage && passage.page === page
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-2 border-b border-border px-4 py-3">
        <FileText className="size-4 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{doc.filename}</p>
          <p className="text-xs text-muted-foreground">
            Page {page} of {pages}
            {passage && !onPassagePage && <> · the cited passage is on page {passage.page}</>}
          </p>
        </div>
        <div className="flex items-center gap-0.5">
          <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30" aria-label="Previous page">
            <ChevronLeft className="size-4" />
          </button>
          <button onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page >= pages} className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30" aria-label="Next page">
            <ChevronRight className="size-4" />
          </button>
          <a href={`${getDownloadUrl(doc, true)}${isPdf ? `#page=${page}` : ''}`} target="_blank" rel="noopener noreferrer" className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" title="Open the file in a new tab">
            <ExternalLink className="size-4" />
          </a>
          <button onClick={onClose} className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto bg-surface-2/60 p-4 scrollbar-thin">
        {error ? (
          <p className="mx-auto mt-16 max-w-sm text-center text-sm text-muted-foreground">{error}</p>
        ) : isPdf ? (
          <PdfPage doc={doc} page={page} passage={onPassagePage ? passage.text : null} quotes={onPassagePage ? target.quotes : undefined} onPages={setPages} onQuality={onQuality} onError={setError} />
        ) : (
          <TextPage doc={doc} page={page} passage={onPassagePage ? passage : null} onQuality={setQuality} onError={setError} />
        )}
      </div>

      {passage && (
        <footer className="flex items-start gap-2 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
          <span className="mt-0.5 inline-block size-2.5 shrink-0 rounded-[2px] bg-[oklch(0.8_0.17_85)]" />
          {onPassagePage && passage.text.startsWith('Image description') ? (
            <span>This passage is an AI model’s description of the whole picture, not words printed on it: check it against the image.</span>
          ) : onPassagePage && quality ? (
            <span>
              {focused ? <>The strong highlight is the exact text the answer relies on; the light tint is the rest of the cited passage. </> : null}
              {QUALITY_NOTE[quality]}
            </span>
          ) : <button onClick={() => setPage(passage.page)} className="underline underline-offset-2 hover:text-foreground">Back to the cited passage on page {passage.page}</button>}
        </footer>
      )}
    </div>
  )
}

/** One PDF page: canvas + pdf.js text layer, with the passage's text items highlighted and scrolled into view. */
function PdfPage({
  doc,
  page,
  passage,
  quotes,
  onPages,
  onQuality,
  onError,
}: {
  doc: DocumentItem
  page: number
  passage: string | null
  quotes?: string[]
  onPages: (n: number) => void
  onQuality: (q: MatchQuality | null, focused?: boolean) => void
  onError: (e: string) => void
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const host = wrap.current
    if (!host) return
    setLoading(true)
    ;(async () => {
      try {
        const pdfjs = await loadPdfJs()
        if (!pdfCache.has(doc.id)) pdfCache.set(doc.id, pdfjs.getDocument({ url: getDownloadUrl(doc, true) }).promise)
        const pdf = await pdfCache.get(doc.id)!
        if (cancelled) return
        onPages(pdf.numPages)
        const p = await pdf.getPage(Math.min(page, pdf.numPages))
        // Measure the scroll area, not the wrapper (it shrinks to its content, so it's 0 before the first render).
        const area = host.closest('.overflow-y-auto') as HTMLElement | null
        const width = Math.max(320, Math.min((area?.clientWidth ?? 800) - 34, 900))
        const viewport = p.getViewport({ scale: width / p.getViewport({ scale: 1 }).width })
        const dpr = window.devicePixelRatio || 1

        host.replaceChildren()
        host.style.width = `${viewport.width}px`
        host.style.height = `${viewport.height}px`
        host.style.setProperty('--total-scale-factor', String(viewport.scale))
        host.style.setProperty('--scale-factor', String(viewport.scale))
        const canvas = document.createElement('canvas')
        canvas.width = Math.floor(viewport.width * dpr)
        canvas.height = Math.floor(viewport.height * dpr)
        canvas.style.width = `${viewport.width}px`
        canvas.style.height = `${viewport.height}px`
        canvas.className = 'block'
        host.appendChild(canvas)
        await p.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined }).promise
        if (cancelled) return

        const layer = document.createElement('div')
        layer.className = 'textLayer'
        host.appendChild(layer)
        const text = new pdfjs.TextLayer({ textContentSource: p.streamTextContent(), container: layer, viewport })
        await text.render()
        if (cancelled) return
        if (passage) {
          const m = matchPassage(text.textContentItemsStr, passage)
          m.items.forEach((i) => text.textDivs[i]?.classList.add('dm-hl'))
          // The sentences the answer relies on: looked for within the passage's own items, so the same
          // phrase elsewhere on the page isn't marked.
          const inPassage = m.items.length ? m.items : text.textContentItemsStr.map((_, i) => i)
          const focus = new Set<number>()
          for (const q of quotes ?? []) {
            const f = matchPassage(inPassage.map((i) => text.textContentItemsStr[i]), q)
            if (f.quality === 'exact' || f.quality === 'anchors') f.items.forEach((k) => focus.add(inPassage[k]))
          }
          focus.forEach((i) => text.textDivs[i]?.classList.add('dm-hl-focus'))
          onQuality(m.quality, focus.size > 0)
          const first = focus.size ? Math.min(...focus) : m.items[0]
          text.textDivs[first]?.scrollIntoView({ block: 'center' })
        } else {
          onQuality(null)
        }
      } catch {
        if (!cancelled) onError('Couldn’t load this document’s pages. Open the file in a new tab instead.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id, page, passage, quotes?.join('\u0000')])

  return (
    <div className="relative mx-auto w-fit">
      {loading && <div className="absolute inset-0 z-10 min-h-[60vh] min-w-[60%] animate-pulse rounded bg-muted" />}
      <div ref={wrap} className="relative mx-auto overflow-hidden rounded-sm bg-white shadow-raised" />
    </div>
  )
}

/** TXT / DOCX: the page's extracted text with the passage highlighted (by its stored span, else by search). */
function TextPage({
  doc,
  page,
  passage,
  onQuality,
  onError,
}: {
  doc: DocumentItem
  page: number
  passage: { text: string; span: [number, number] | null } | null
  onQuality: (q: MatchQuality | null) => void
  onError: (e: string) => void
}) {
  const [text, setText] = useState<string | null>(null)
  const mark = useRef<HTMLElement>(null)

  useEffect(() => {
    setText(null)
    getPageText(doc.id, page)
      .then((r) => setText(r.text))
      .catch(() => onError('Couldn’t load this page’s text.'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id, page])

  let span: [number, number] | null = null
  if (text && passage) {
    span = passage.span && text.slice(passage.span[0], passage.span[1]) === passage.text ? passage.span : null
    if (!span) {
      const i = text.indexOf(passage.text)
      span = i >= 0 ? [i, i + passage.text.length] : null
    }
  }

  useEffect(() => {
    if (!text || !passage) return onQuality(null)
    onQuality(span ? 'exact' : 'none')
    mark.current?.scrollIntoView({ block: 'center' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, passage])

  if (text === null) return <div className="mx-auto h-[60vh] max-w-2xl animate-pulse rounded-lg bg-muted" />
  return (
    <article className={cn('mx-auto max-w-2xl whitespace-pre-wrap rounded-lg bg-card p-6 text-[14px] leading-relaxed shadow-soft')}>
      {span ? (
        <>
          {text.slice(0, span[0])}
          <mark ref={mark} className="rounded-[2px] bg-highlight px-0.5 text-foreground">
            {text.slice(span[0], span[1])}
          </mark>
          {text.slice(span[1])}
        </>
      ) : (
        text
      )}
    </article>
  )
}
