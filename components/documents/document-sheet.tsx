'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, CircleAlert, Copy, Download, ExternalLink, FolderOpen, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { btn } from '@/components/shared/brand'
import { cn } from '@/lib/utils'
import { getDownloadUrl, getEvalSummary } from '@/lib/api'
import { collectionHref } from '@/lib/collection-href'
import { formatBytes, formatDay, isDriveUrl, isNotionUrl, pct, plural, wholeWords } from '@/lib/format'
import type { CollectionItem, DocumentItem, EvalSummary } from '@/lib/types'
import { useKeptUntil } from '@/lib/features'
import { DocumentMenu, SampleBadge, type DocumentHandlers } from './document-card'
import { PrivacyBadge } from './privacy-dialog'
import { Cover, kindOf, titleOf } from './cover'

/** One document, taken off the shelf: the thing itself on the left, everything known about it on the right. */
export function DocumentSheet({
  doc,
  open,
  collections,
  onOpenChange,
  onOpenDetails,
  onRename,
  onDelete,
}: DocumentHandlers & {
  doc: DocumentItem | null
  open: boolean
  collections: CollectionItem[]
  onOpenChange: (o: boolean) => void
}) {
  const [evalSummary, setEvalSummary] = useState<EvalSummary | null | undefined>(undefined)
  const docId = doc?.id
  const kept = useKeptUntil(doc && !doc.demo ? doc.uploadedAt : undefined)

  useEffect(() => {
    if (!open || !docId) return
    setEvalSummary(undefined)
    getEvalSummary(docId).then(setEvalSummary)
  }, [open, docId])

  if (!doc) return null
  const ready = doc.status === 'indexed'
  const failed = doc.status === 'failed' || doc.status === 'error'
  const inside = collections.filter((c) => c.documentIds.includes(doc.id))

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto scrollbar-thin sm:max-w-[min(60rem,94vw)]">
        <div className="grid min-h-full md:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)]">
          <Tilt className="plate relative flex items-center justify-center overflow-hidden !border-0 px-10 py-12 md:sticky md:top-0 md:h-dvh">
            <Cover doc={doc} className="w-full max-w-[19rem] drop-in cover-on" />
          </Tilt>

          <div className="flex flex-col px-6 pb-8 pt-10 sm:px-9 md:pt-16">
            <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
              <span className="uppercase">{kindOf(doc)}</span>
              {doc.demo && <SampleBadge />}
              <PrivacyBadge doc={doc} />
            </p>
            <SheetTitle className="mt-3 break-words font-display !text-[clamp(1.7rem,1.2rem+1.6vw,2.5rem)] font-semibold">{titleOf(doc.filename)}</SheetTitle>
            <SheetDescription className="mt-4 text-[15px] leading-relaxed">
              {ready ? (
                <>
                  {plural(doc.pages, 'page')}, cut into {plural(doc.chunks, 'passage')} you can ask about. {formatBytes(doc.sizeBytes)}, added {formatDay(doc.uploadedAt)}
                  {kept ? (
                    <>
                      , <span className={cn(kept.left <= 2 && 'font-medium text-warning')}>kept until {kept.day}</span>
                    </>
                  ) : null}
                  .
                </>
              ) : failed ? (
                <span className="flex items-start gap-2 text-destructive">
                  <CircleAlert className="mt-1 size-4 shrink-0" /> {doc.error ?? 'This document could not be read.'}
                </span>
              ) : (
                <span className="pulse-text">{doc.progress ?? 'Being read. You can ask it in a moment.'}</span>
              )}
            </SheetDescription>

            <div className="mt-7 flex flex-wrap items-center gap-2">
              {ready && (
                <Link href={`/chat?docId=${doc.id}`} className={cn(btn.accent, '!h-11 rounded-full !px-5')}>
                  Ask this document <ArrowUpRight />
                </Link>
              )}
              <button onClick={() => window.open(getDownloadUrl(doc, true), '_blank', 'noopener')} className={cn(btn.secondary, '!h-11 rounded-full')}>
                <ExternalLink /> Open it
              </button>
              <DocumentMenu doc={doc} onOpenDetails={onOpenDetails} onRename={onRename} onDelete={onDelete} inSheet className="size-11 rounded-full" />
            </div>

            {doc.summary && (
              <section className="mt-10">
                <h3 className="label-mono">It begins</h3>
                <p className="mt-3 line-clamp-6 border-l-2 border-evidence pl-4 text-[15px] leading-relaxed text-muted-foreground">{wholeWords(doc.summary)}</p>
              </section>
            )}

            <dl className="mt-9 divide-y divide-border border-y border-border text-[14px]">
              {inside.length > 0 && (
                <Row label="Kept in">
                  <span className="flex flex-wrap justify-end gap-x-3 gap-y-1">
                    {inside.map((c) => (
                      <Link key={c.id} href={collectionHref(c)} className="inline-flex items-center gap-1.5 hover:text-brand">
                        <FolderOpen className="size-3.5" /> {c.name}
                      </Link>
                    ))}
                  </span>
                </Row>
              )}
              {(doc.sourceUrl || doc.origin === 'dropbox' || doc.origin === 'telegram') && (
                <Row label="Came from">
                  {doc.sourceUrl ? (
                    <a href={doc.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer" className="inline-flex min-w-0 max-w-full items-center gap-1 hover:text-brand" title={doc.sourceUrl}>
                      <span className="truncate">{isDriveUrl(doc.sourceUrl) ? 'Google Drive' : isNotionUrl(doc.sourceUrl) ? 'Notion' : doc.sourceUrl.replace(/^https?:\/\//, '')}</span>
                      <ArrowUpRight className="size-3.5 shrink-0" />
                    </a>
                  ) : doc.origin === 'dropbox' ? (
                    'Dropbox'
                  ) : (
                    'Telegram'
                  )}
                </Row>
              )}
              {ready && doc.pages > 0 && <Row label="Found by">meaning and by word, {(doc.chunks / doc.pages).toFixed(1)} passages a page</Row>}
              {ready && !!doc.ocrPages && (
                <Row label="Scanned pages">
                  {plural(doc.ocrPages, 'page')} read with OCR, text only
                  {doc.ocrSkippedPages ? `; ${doc.ocrSkippedPages} more went over the limit` : ''}
                </Row>
              )}
              <Row label="Tested">
                {evalSummary === undefined ? (
                  <span className="inline-block h-4 w-24 animate-pulse rounded bg-muted align-middle" />
                ) : evalSummary ? (
                  <span className="tabular-nums">
                    right passage in the top five {pct(evalSummary.hit_rate_at_k)} of the time, {pct(evalSummary.faithfulness_score)} faithful (MRR {evalSummary.mrr.toFixed(2)})
                  </span>
                ) : (
                  <span className="text-muted-foreground">Not yet</span>
                )}
              </Row>
            </dl>

            <div className="mt-auto flex flex-wrap gap-1 pt-8">
              <Act icon={Download} label="Download" run={() => window.open(getDownloadUrl(doc), '_blank', 'noopener')} />
              {!doc.demo && <Act icon={Pencil} label="Rename" run={() => onRename(doc)} />}
              <Act icon={Copy} label="Copy its ID" run={() => navigator.clipboard.writeText(doc.id).then(() => toast.success('ID copied'))} />
              {!doc.demo && <Act icon={Trash2} label="Delete" danger run={() => onDelete(doc)} />}
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right">{children}</dd>
    </div>
  )
}

function Act({ icon: Icon, label, run, danger }: { icon: typeof Copy; label: string; run: () => void; danger?: boolean }) {
  return (
    <button onClick={run} className={cn(btn.ghost, 'px-2.5 text-[13px]', danger && 'hover:!bg-destructive/10 hover:!text-destructive')}>
      <Icon className="!size-3.5" /> {label}
    </button>
  )
}

/** Holds a thing that turns a little to face the pointer. */
export function Tilt({ className, children }: { className?: string; children: React.ReactNode }) {
  const inner = useRef<HTMLDivElement>(null)
  return (
    <div
      className={className}
      style={{ perspective: 900 }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || !inner.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return
        const r = e.currentTarget.getBoundingClientRect()
        const x = (e.clientX - r.left) / r.width - 0.5
        const y = (e.clientY - r.top) / r.height - 0.5
        inner.current.style.transform = `rotateY(${x * 16}deg) rotateX(${-y * 12}deg)`
      }}
      onPointerLeave={() => inner.current && (inner.current.style.transform = '')}
    >
      <div ref={inner} className="flex w-full justify-center transition-transform duration-300 ease-out">
        {children}
      </div>
    </div>
  )
}
